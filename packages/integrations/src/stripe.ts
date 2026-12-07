import { currencyExponent, todayIso } from "@dawnstudio/core";
import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import type { IntegrationProvider, ProviderPayment } from "./types";

/**
 * Stripe payment links, with a restricted API key (no backend needed). A desktop app can't
 * receive webhooks, so payments are pulled: the app asks Stripe for the link's completed
 * Checkout Sessions and records each paid one once.
 */

const API = "https://api.stripe.com/v1";

const configSchema = z.object({});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({
	apiKey: z
		.string()
		.trim()
		.regex(
			/^(rk|sk)_(live|test)_[A-Za-z0-9]{10,}$/,
			"Paste a restricted key (rk_live_…) or a secret key (sk_live_…)",
		),
});
type Secrets = z.infer<typeof secretsSchema>;

const PERMISSIONS = "Products, Prices and Payment Links: Write; Checkout Sessions: Read";

/**
 * Stripe's amounts mostly match ISO minor units, with exceptions: ISK is sent with two
 * (always zero) decimals, and three-decimal currencies must end in 0.
 */
export function toStripeAmount(minor: number, currency: string): number {
	if (currency === "ISK") return minor * 100;
	if (currencyExponent(currency) === 3 && minor % 10 !== 0) {
		throw new IntegrationError(
			"provider",
			`Stripe can only charge ${currency} amounts in steps of 0.010.`,
		);
	}
	return minor;
}

export function fromStripeAmount(amount: number, currency: string): number {
	return currency === "ISK" ? Math.round(amount / 100) : amount;
}

const errorBody = z.object({
	error: z.object({
		type: z.string().optional(),
		code: z.string().optional(),
		message: z.string().optional(),
		param: z.string().optional(),
	}),
});

function stripeError(status: number, body: unknown): IntegrationError {
	const error = errorBody.safeParse(body).data?.error;
	if (status === 401) {
		return new IntegrationError(
			"auth",
			"Stripe didn't accept the API key. It may have been rolled or deleted.",
		);
	}
	if (status === 403 || error?.code === "secret_key_required") {
		return new IntegrationError(
			"permission",
			`The key is missing a permission Stripe needs. Give the restricted key: ${PERMISSIONS}.`,
		);
	}
	if (status === 429) {
		return new IntegrationError("provider", "Stripe is busy (rate limit). Try again in a moment.");
	}
	return new IntegrationError(
		"provider",
		error?.message ? `Stripe said: ${error.message}` : `Stripe answered with an error (${status}).`,
	);
}

/** Flattens `{ a: { b: 1 } }` into Stripe's form encoding, `a[b]=1`. */
export function formEncode(params: Record<string, unknown>, prefix = ""): string[] {
	return Object.entries(params).flatMap(([key, value]) => {
		const name = prefix ? `${prefix}[${key}]` : key;
		if (value === undefined || value === null) return [];
		if (Array.isArray(value)) {
			return value.flatMap((item, index) =>
				typeof item === "object" && item !== null
					? formEncode(item as Record<string, unknown>, `${name}[${index}]`)
					: [`${encodeURIComponent(`${name}[${index}]`)}=${encodeURIComponent(String(item))}`],
			);
		}
		if (typeof value === "object") return formEncode(value as Record<string, unknown>, name);
		return [`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`];
	});
}

async function call<T extends z.ZodType>(
	secrets: Secrets,
	schema: T,
	path: string,
	{ method = "GET", params }: { method?: "GET" | "POST"; params?: Record<string, unknown> } = {},
): Promise<z.infer<T>> {
	const encoded = params ? formEncode(params).join("&") : "";
	const url = method === "GET" && encoded ? `${API}${path}?${encoded}` : `${API}${path}`;
	const response = await request("Stripe", url, {
		method,
		headers: {
			Authorization: `Bearer ${secrets.apiKey}`,
			...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
		},
		body: method === "POST" ? encoded : undefined,
	});
	const body = await readJson(response);
	if (!response.ok) throw stripeError(response.status, body);
	const parsed = schema.safeParse(body);
	if (!parsed.success) {
		throw new IntegrationError("provider", "Stripe sent an answer the app doesn't understand.");
	}
	return parsed.data;
}

const accountBody = z.object({
	id: z.string(),
	settings: z
		.object({ dashboard: z.object({ display_name: z.string().nullish() }).nullish() })
		.nullish(),
	business_profile: z.object({ name: z.string().nullish() }).nullish(),
});
const listBody = z.object({ data: z.array(z.unknown()) });
const priceBody = z.object({ id: z.string() });
const linkBody = z.object({ id: z.string(), url: z.string(), active: z.boolean() });
const sessionsBody = z.object({
	data: z.array(
		z.object({
			id: z.string(),
			status: z.string().nullish(),
			payment_status: z.string(),
			amount_total: z.number().nullish(),
			currency: z.string().nullish(),
			created: z.number(),
		}),
	),
	has_more: z.boolean().optional(),
});

const isTestKey = (secrets: Secrets) => secrets.apiKey.includes("_test_");

export const stripeProvider: IntegrationProvider<Config, Secrets> = {
	info: {
		id: "stripe",
		name: "Stripe",
		description: "Card payment links that mark invoices paid.",
		capabilities: ["payment-link", "payment-status"],
		fields: [
			{
				name: "apiKey",
				label: "Restricted API key",
				kind: "password",
				secret: true,
				placeholder: "rk_live_…",
			},
		],
		setup: [
			"In the Stripe Dashboard, open Developers → API keys → Create restricted key.",
			`Allow: ${PERMISSIONS}. Leave everything else at None.`,
			"Use a test-mode key (rk_test_…) to try it out first.",
		],
		docsUrl: "https://docs.stripe.com/keys#create-restricted-api-secret-key",
	},
	configSchema,
	secretsSchema,

	async test({ secrets }) {
		// Proves the key works and can see payment links.
		await call(secrets, listBody, "/payment_links", { params: { limit: 1 } });
		// The account's name is a nice-to-have: restricted keys often can't read it.
		const account = await call(secrets, accountBody, "/account").catch(() => null);
		const name =
			account?.settings?.dashboard?.display_name ||
			account?.business_profile?.name ||
			account?.id ||
			"Stripe account";
		return { account: name, note: isTestKey(secrets) ? "Test mode" : undefined };
	},

	async createPaymentLink({ secrets }, payment) {
		const metadata = { invoice_id: payment.invoiceId, invoice_number: payment.number };
		const price = await call(secrets, priceBody, "/prices", {
			method: "POST",
			params: {
				currency: payment.currency.toLowerCase(),
				unit_amount: toStripeAmount(payment.amount, payment.currency),
				product_data: { name: `Invoice ${payment.number}`, metadata },
				metadata,
			},
		});
		const link = await call(secrets, linkBody, "/payment_links", {
			method: "POST",
			params: {
				line_items: [{ price: price.id, quantity: 1 }],
				metadata,
				payment_intent_data: {
					description: `Invoice ${payment.number} from ${payment.businessName}`,
					metadata,
				},
				// One payment only, so the invoice can't be paid twice.
				restrictions: { completed_sessions: { limit: 1 } },
				after_completion: {
					type: "hosted_confirmation",
					hosted_confirmation: {
						custom_message: `Thank you! Your payment for invoice ${payment.number} was received.`,
					},
				},
			},
		});
		return { externalId: link.id, url: link.url };
	},

	async syncPaymentStatus({ secrets }, { externalId, currency }) {
		const link = await call(secrets, linkBody, `/payment_links/${encodeURIComponent(externalId)}`);
		const sessions = await call(secrets, sessionsBody, "/checkout/sessions", {
			params: { payment_link: externalId, limit: 100 },
		});
		const payments: ProviderPayment[] = sessions.data
			.filter(
				(session) =>
					session.status !== "expired" &&
					session.payment_status === "paid" &&
					typeof session.amount_total === "number",
			)
			.map((session) => ({
				reference: `stripe:${session.id}`,
				amount: fromStripeAmount(session.amount_total ?? 0, currency),
				date: todayIso(new Date(session.created * 1000)),
				method: "Stripe",
			}));
		return { active: link.active, payments };
	},

	async deactivatePaymentLink({ secrets }, { externalId }) {
		await call(secrets, linkBody, `/payment_links/${encodeURIComponent(externalId)}`, {
			method: "POST",
			params: { active: false },
		});
	},
};
