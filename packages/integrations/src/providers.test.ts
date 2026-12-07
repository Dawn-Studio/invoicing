import { afterEach, describe, expect, it, vi } from "vitest";
import { IntegrationError } from "./errors";
import { resendEmail, resendProvider } from "./resend";
import { slackProvider } from "./slack";
import { smtpError, smtpMessage } from "./smtp";
import { formEncode, fromStripeAmount, stripeProvider, toStripeAmount } from "./stripe";
import type { DeliveryContext } from "./types";

interface Call {
	url: string;
	method: string;
	headers: Record<string, string>;
	body: string;
}

/** Answers fetch calls from a list of routes, and records them. */
function stubFetch(routes: [match: string, status: number, body: unknown][]) {
	const calls: Call[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			const call: Call = {
				url,
				method: init.method ?? "GET",
				headers: (init.headers ?? {}) as Record<string, string>,
				body: typeof init.body === "string" ? init.body : "",
			};
			calls.push(call);
			const route = routes.find(([match]) => `${call.method} ${url}`.includes(match));
			if (!route) throw new Error(`No route for ${call.method} ${url}`);
			const [, status, body] = route;
			return new Response(body === null ? null : JSON.stringify(body), { status });
		}),
	);
	return calls;
}

afterEach(() => vi.unstubAllGlobals());

const delivery: DeliveryContext = {
	to: "ingrid@halden.se",
	cc: ["ap@halden.se"],
	subject: "Invoice INV-0042",
	body: "Hi Ingrid,\nHere it is.",
	attachment: {
		fileName: "INV-0042.pdf",
		contentType: "application/pdf",
		content: new TextEncoder().encode("%PDF-1.7"),
	},
	senderName: "Dawn Studio",
};

const expectIntegrationError = async (promise: Promise<unknown>, kind: string, text?: RegExp) => {
	const error = await promise.then(
		() => null,
		(failure: unknown) => failure,
	);
	expect(error).toBeInstanceOf(IntegrationError);
	expect((error as IntegrationError).kind).toBe(kind);
	if (text) expect((error as IntegrationError).message).toMatch(text);
};

describe("smtp", () => {
	const config = {
		host: "smtp.example.com",
		port: 587,
		security: "starttls" as const,
		username: "me",
		fromAddress: "billing@studio.com",
		fromName: "",
	};

	it("builds a text message with the PDF, named after the business by default", () => {
		const message = smtpMessage(config, delivery);
		expect(message.from).toEqual({ name: "Dawn Studio", address: "billing@studio.com" });
		expect(message.cc).toEqual(["ap@halden.se"]);
		expect(message.attachments?.[0]).toMatchObject({ filename: "INV-0042.pdf" });
		expect(smtpMessage({ ...config, fromName: "Billing" }, { ...delivery, cc: [] })).toMatchObject({
			from: { name: "Billing" },
			cc: undefined,
		});
	});

	it("explains common failures", () => {
		expect(smtpError(Object.assign(new Error("x"), { code: "EAUTH" }), config).kind).toBe("auth");
		const offline = smtpError(Object.assign(new Error("x"), { code: "ETIMEDOUT" }), config);
		expect(offline.kind).toBe("network");
		expect(offline.breaksConnection).toBe(false);
		expect(offline.message).toContain("smtp.example.com:587");
		const reply = smtpError(Object.assign(new Error("x"), { response: "550 No relay" }), config);
		expect(reply.message).toContain("550 No relay");
	});
});

describe("resend", () => {
	const connection = {
		config: { fromAddress: "billing@studio.com", fromName: "" },
		secrets: { apiKey: "re_1234567890abcdef" },
	};

	it("sends the email with the PDF as base64", async () => {
		const calls = stubFetch([["POST https://api.resend.com/emails", 200, { id: "em_1" }]]);
		await expect(resendProvider.deliver?.(connection, delivery)).resolves.toEqual({ id: "em_1" });
		const body = JSON.parse(calls[0]?.body ?? "{}");
		expect(body).toMatchObject({
			from: "Dawn Studio <billing@studio.com>",
			to: ["ingrid@halden.se"],
			cc: ["ap@halden.se"],
		});
		expect(Buffer.from(body.attachments[0].content, "base64").toString()).toBe("%PDF-1.7");
		expect(calls[0]?.headers.Authorization).toBe("Bearer re_1234567890abcdef");
	});

	it("strips characters that would break the From header", () => {
		expect(resendEmail({ ...connection.config, fromName: 'A "B" <C>' }, delivery).from).toBe(
			"A B C <billing@studio.com>",
		);
	});

	it("checks that the from domain is verified", async () => {
		stubFetch([["domains", 200, { data: [{ name: "studio.com", status: "verified" }] }]]);
		await expect(resendProvider.test(connection)).resolves.toEqual({
			account: "billing@studio.com",
		});
		stubFetch([["domains", 200, { data: [{ name: "studio.com", status: "pending" }] }]]);
		await expectIntegrationError(resendProvider.test(connection), "config", /isn't verified/);
		stubFetch([["domains", 200, { data: [] }]]);
		await expectIntegrationError(resendProvider.test(connection), "config", /isn't one of/);
	});

	it("accepts sending-only keys and reports bad keys", async () => {
		stubFetch([["domains", 401, { name: "restricted_api_key", message: "restricted" }]]);
		await expect(resendProvider.test(connection)).resolves.toMatchObject({
			note: expect.stringContaining("Sending-only"),
		});
		stubFetch([["domains", 401, { name: "invalid_api_key" }]]);
		await expectIntegrationError(resendProvider.test(connection), "auth");
	});

	it("turns an unverified sender into a config error", async () => {
		stubFetch([
			[
				"emails",
				403,
				{ name: "validation_error", message: "The studio.com domain is not verified." },
			],
		]);
		await expectIntegrationError(
			resendProvider.deliver?.(connection, delivery) ?? Promise.resolve(),
			"config",
			/Verify its domain/,
		);
	});
});

describe("stripe", () => {
	const connection = { config: {}, secrets: { apiKey: "rk_test_1234567890abcdef" } };
	const payment = {
		invoiceId: "inv_1",
		number: "INV-0042",
		currency: "EUR",
		amount: 76_000,
		clientName: "Halden",
		businessName: "Dawn Studio",
	};

	it("encodes nested parameters the way Stripe expects", () => {
		expect(
			formEncode({ a: 1, b: { c: "x y" }, d: [{ e: 2 }], skip: undefined }).map(decodeURIComponent),
		).toEqual(["a=1", "b[c]=x y", "d[0][e]=2"]);
	});

	it("converts amounts for Stripe's currency rules", () => {
		expect(toStripeAmount(1234, "EUR")).toBe(1234);
		expect(toStripeAmount(500, "JPY")).toBe(500);
		expect(toStripeAmount(500, "ISK")).toBe(50_000);
		expect(fromStripeAmount(50_000, "ISK")).toBe(500);
		expect(toStripeAmount(1230, "KWD")).toBe(1230);
		expect(() => toStripeAmount(1234, "KWD")).toThrow(IntegrationError);
	});

	it("creates a one-time payment link for the balance", async () => {
		const calls = stubFetch([
			["POST https://api.stripe.com/v1/prices", 200, { id: "price_1" }],
			[
				"POST https://api.stripe.com/v1/payment_links",
				200,
				{ id: "plink_1", url: "https://buy.stripe.com/test_1", active: true },
			],
		]);
		await expect(stripeProvider.createPaymentLink?.(connection, payment)).resolves.toEqual({
			externalId: "plink_1",
			url: "https://buy.stripe.com/test_1",
		});
		const price = decodeURIComponent(calls[0]?.body ?? "");
		expect(price).toContain("currency=eur");
		expect(price).toContain("unit_amount=76000");
		expect(price).toContain("product_data[name]=Invoice INV-0042");
		const link = decodeURIComponent(calls[1]?.body ?? "");
		expect(link).toContain("line_items[0][price]=price_1");
		expect(link).toContain("restrictions[completed_sessions][limit]=1");
		expect(link).toContain("metadata[invoice_id]=inv_1");
	});

	it("reports paid sessions once each and the link's state", async () => {
		stubFetch([
			[
				"GET https://api.stripe.com/v1/payment_links/plink_1",
				200,
				{ id: "plink_1", url: "https://buy.stripe.com/x", active: false },
			],
			[
				"checkout/sessions",
				200,
				{
					data: [
						{
							id: "cs_paid",
							status: "complete",
							payment_status: "paid",
							amount_total: 76_000,
							created: 1_795_000_000,
						},
						{
							id: "cs_pending",
							status: "complete",
							payment_status: "unpaid",
							amount_total: 76_000,
							created: 1_795_000_000,
						},
						{ id: "cs_open", status: "open", payment_status: "unpaid", created: 1_795_000_000 },
					],
				},
			],
		]);
		const status = await stripeProvider.syncPaymentStatus?.(connection, {
			externalId: "plink_1",
			currency: "EUR",
		});
		expect(status?.active).toBe(false);
		expect(status?.payments).toEqual([
			{ reference: "stripe:cs_paid", amount: 76_000, date: expect.any(String), method: "Stripe" },
		]);
	});

	it("names the permissions a restricted key is missing", async () => {
		stubFetch([["payment_links", 403, { error: { message: "nope" } }]]);
		await expectIntegrationError(stripeProvider.test(connection), "permission", /Payment Links/);
		stubFetch([["payment_links", 401, { error: { message: "Invalid API Key" } }]]);
		await expectIntegrationError(stripeProvider.test(connection), "auth");
	});

	it("works when the key can't read the account name", async () => {
		stubFetch([
			["payment_links", 200, { data: [] }],
			["/v1/account", 403, { error: { message: "no" } }],
		]);
		await expect(stripeProvider.test(connection)).resolves.toEqual({
			account: "Stripe account",
			note: "Test mode",
		});
	});
});

describe("slack", () => {
	const connection = { config: {}, secrets: { token: "xoxb-1234567890-abcdef" } };

	it("uploads the PDF and shares it with the message", async () => {
		const calls = stubFetch([
			[
				"files.getUploadURLExternal",
				200,
				{ ok: true, upload_url: "https://files.slack.com/upload/v1/abc", file_id: "F1" },
			],
			["https://files.slack.com/upload/v1/abc", 200, null],
			["files.completeUploadExternal", 200, { ok: true }],
		]);
		await expect(slackProvider.deliver?.(connection, { ...delivery, to: "C123" })).resolves.toEqual(
			{ id: "F1" },
		);
		expect(new URLSearchParams(calls[0]?.body).get("length")).toBe("8");
		const complete = new URLSearchParams(calls[2]?.body);
		expect(complete.get("channel_id")).toBe("C123");
		expect(complete.get("initial_comment")).toBe("Hi Ingrid,\nHere it is.");
		expect(JSON.parse(complete.get("files") ?? "[]")).toEqual([
			{ id: "F1", title: "Invoice INV-0042" },
		]);
	});

	it("opens a direct message for a person", async () => {
		const calls = stubFetch([
			["conversations.open", 200, { ok: true, channel: { id: "D9" } }],
			["files.getUploadURLExternal", 200, { ok: true, upload_url: "https://u/x", file_id: "F1" }],
			["https://u/x", 200, null],
			["files.completeUploadExternal", 200, { ok: true }],
		]);
		await slackProvider.deliver?.(connection, { ...delivery, to: "U42" });
		expect(new URLSearchParams(calls[3]?.body).get("channel_id")).toBe("D9");
	});

	it("explains Slack's error codes", async () => {
		stubFetch([["files.getUploadURLExternal", 200, { ok: false, error: "not_in_channel" }]]);
		await expectIntegrationError(
			slackProvider.deliver?.(connection, { ...delivery, to: "C1" }) ?? Promise.resolve(),
			"provider",
			/\/invite/,
		);
		stubFetch([["auth.test", 200, { ok: false, error: "invalid_auth" }]]);
		await expectIntegrationError(slackProvider.test(connection), "auth");
	});

	it("lists joined channels and people, skipping lists it has no scope for", async () => {
		stubFetch([
			[
				"conversations.list",
				200,
				{
					ok: true,
					channels: [
						{ id: "C1", name: "billing", is_member: true },
						{ id: "C2", name: "random", is_member: false },
					],
				},
			],
			["users.list", 200, { ok: false, error: "missing_scope", needed: "users:read" }],
		]);
		await expect(slackProvider.destinations?.(connection)).resolves.toEqual([
			{ id: "C1", name: "#billing", kind: "channel" },
		]);
	});
});
