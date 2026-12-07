import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import { OAUTH_CLIENTS } from "./oauth-clients";
import type { DeliveryContext, IntegrationProvider } from "./types";

/**
 * Resend's email API, from a verified sending domain. "Sign in with Resend" (OAuth 2.1, PKCE,
 * public client) asks only for `emails:send`; its access tokens last 15 minutes and refresh,
 * and can't list domains, so the domain is checked on the first send. A pasted API key works
 * too and lets the app check the domain up front.
 */

const API = "https://api.resend.com";

const configSchema = z.object({
	fromAddress: z.email("Enter the address emails come from"),
	fromName: z.string().trim().max(120).default(""),
});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({
	/** An API key (re_…), or the access token of a sign-in. */
	apiKey: z.string().trim().min(10, "Paste a Resend API key (re_…)").max(4000),
});

/** Pasted API keys start with re_; sign-in tokens are JWTs. */
const isApiKey = (secrets: Secrets) => secrets.apiKey.startsWith("re_");
type Secrets = z.infer<typeof secretsSchema>;

const errorBody = z.object({ name: z.string().optional(), message: z.string().optional() });
const domainsBody = z.object({
	data: z.array(z.object({ name: z.string(), status: z.string() })),
});

function resendError(status: number, body: unknown, fromAddress: string): IntegrationError {
	const { name, message } = errorBody.safeParse(body).data ?? {};
	if (status === 401 || name === "invalid_api_key" || name === "missing_api_key") {
		return new IntegrationError("auth", "Resend didn't accept the API key.");
	}
	if (name === "invalid_from_address" || (message && /domain is not verified/i.test(message))) {
		return new IntegrationError(
			"config",
			`Resend can't send from ${fromAddress} yet. Verify its domain in Resend → Domains.`,
		);
	}
	if (status === 429) {
		return new IntegrationError("provider", "Resend's sending limit was reached. Try again later.");
	}
	return new IntegrationError(
		status === 403 ? "permission" : "provider",
		message ? `Resend said: ${message}` : `Resend answered with an error (${status}).`,
	);
}

/** The JSON body for POST /emails. */
export function resendEmail(config: Config, delivery: DeliveryContext) {
	const name = (config.fromName || delivery.senderName).replaceAll(/["<>]/g, "");
	return {
		from: name ? `${name} <${config.fromAddress}>` : config.fromAddress,
		to: [delivery.to],
		...(delivery.cc.length > 0 ? { cc: delivery.cc } : {}),
		subject: delivery.subject,
		text: delivery.body,
		attachments: [
			{
				filename: delivery.attachment.fileName,
				content: Buffer.from(delivery.attachment.content).toString("base64"),
				content_type: delivery.attachment.contentType,
			},
		],
	};
}

export const resendProvider: IntegrationProvider<Config, Secrets> = {
	oauth: {
		label: "Sign in with Resend",
		note: "Lets the app send emails only. Enter the address to send from first.",
		client: OAUTH_CLIENTS.resend,
		authorizeUrl: `${API}/oauth/authorize`,
		tokenUrl: `${API}/oauth/token`,
		scopes: ["emails:send"],
		redirect: { host: "127.0.0.1", path: "/oauth/callback" },
		tokenField: "apiKey",
		// Resend has no "who am I"; the address being set up names the connection.
		describe: async () => ({ account: "" }),
		revoke: async ({ refreshToken }) => {
			if (!refreshToken || !OAUTH_CLIENTS.resend) return;
			await request("Resend", `${API}/oauth/revoke`, {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({
					token: refreshToken,
					token_type_hint: "refresh_token",
					client_id: OAUTH_CLIENTS.resend.clientId,
				}).toString(),
			}).catch(() => {});
		},
	},
	info: {
		id: "resend",
		name: "Resend",
		description: "Email API: send from your own domain.",
		capabilities: ["deliver"],
		deliveryKind: "email",
		fields: [
			{
				name: "apiKey",
				label: "API key",
				kind: "password",
				secret: true,
				placeholder: "re_…",
			},
			{
				name: "fromAddress",
				label: "From address",
				kind: "email",
				placeholder: "billing@studio.com",
				help: "Its domain must be verified in Resend.",
			},
			{
				name: "fromName",
				label: "From name",
				kind: "text",
				optional: true,
				help: "Leave empty to use your business name.",
			},
		],
		setup: [
			"In Resend, add and verify your domain under Domains.",
			"Create an API key under API Keys. A sending-only key is enough; a full-access key also lets the app check the domain.",
		],
		docsUrl: "https://resend.com/docs/dashboard/api-keys/introduction",
	},
	configSchema,
	secretsSchema,

	async test({ config, secrets }) {
		if (!isApiKey(secrets)) {
			return {
				account: config.fromAddress,
				note: "The sending domain is checked on the first send",
			};
		}
		const response = await request("Resend", `${API}/domains`, {
			headers: { Authorization: `Bearer ${secrets.apiKey}` },
		});
		const body = await readJson(response);
		// Sending-only keys can't list domains; that's fine, the first send checks the address.
		if (response.status === 401 && errorBody.safeParse(body).data?.name === "restricted_api_key") {
			return {
				account: config.fromAddress,
				note: "Sending-only key: the address is checked on the first send",
			};
		}
		if (!response.ok) throw resendError(response.status, body, config.fromAddress);
		const domain = config.fromAddress.split("@")[1]?.toLowerCase();
		const domains = domainsBody.safeParse(body).data?.data ?? [];
		const match = domains.find((entry) => entry.name.toLowerCase() === domain);
		if (!match) {
			throw new IntegrationError(
				"config",
				`${domain} isn't one of your Resend domains. Add and verify it in Resend → Domains.`,
			);
		}
		if (match.status !== "verified") {
			throw new IntegrationError(
				"config",
				`${domain} isn't verified in Resend yet (it's ${match.status}). Finish the DNS steps in Resend → Domains.`,
			);
		}
		return { account: config.fromAddress };
	},

	async deliver({ config, secrets }, delivery) {
		const response = await request("Resend", `${API}/emails`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${secrets.apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify(resendEmail(config, delivery)),
			signal: delivery.signal,
		});
		const body = await readJson(response);
		if (!response.ok) throw resendError(response.status, body, config.fromAddress);
		const sent = z.object({ id: z.string() }).safeParse(body);
		return { id: sent.data?.id ?? null };
	},
};
