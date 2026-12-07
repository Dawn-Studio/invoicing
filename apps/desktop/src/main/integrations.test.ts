import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	createRepositories,
	type OpenedDatabase,
	openDatabase,
	type Repositories,
} from "@dawnstudio/db";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCommand } from "../shared/api";
import { Integrations } from "./integrations";
import type { WorkspaceManager } from "./workspaces";

const userData = mkdtempSync(join(tmpdir(), "invoicing-integrations-"));

// The app's Resend registration, read when the providers load.
vi.hoisted(() => {
	process.env.INVOICING_RESEND_CLIENT_ID = "https://example.com/oauth/resend.json";
});

// The browser part of sign-in: the user approves at once and comes back with a code.
vi.mock("./assistant/loopback", async (original) => ({
	...(await original<typeof import("./assistant/loopback")>()),
	signInWithBrowser: vi.fn(async ({ authorizeUrl }: { authorizeUrl: (r: string) => string }) => {
		const redirectUri = "http://127.0.0.1:5555/oauth/callback";
		const state = new URL(authorizeUrl(redirectUri)).searchParams.get("state") ?? "";
		return { params: new URLSearchParams({ code: "code-1", state }), redirectUri };
	}),
}));

// A keychain stand-in: "encrypts" by keeping the text, so the test can read what was stored.
vi.mock("electron", () => ({
	app: { getPath: () => userData },
	safeStorage: {
		isAsyncEncryptionAvailable: async () => true,
		encryptStringAsync: async (text: string) => Buffer.from(text),
		decryptStringAsync: async (bytes: Buffer) => ({
			result: bytes.toString(),
			shouldReEncrypt: false,
		}),
	},
}));
// Rendering PDFs needs a real Electron window; payment links don't use it.
vi.mock("./email", () => ({ invoicePdf: vi.fn() }));

const migrationsFolder = fileURLToPath(
	new URL("../../../../packages/db/migrations", import.meta.url),
);

let database: OpenedDatabase;
let repos: Repositories;
let integrations: Integrations;
let commands: AppCommand[];
let stripe: { linkActive: boolean; sessions: unknown[]; keyValid: boolean; posts: string[] };

/** A tiny Stripe: enough of the API for keys, prices, payment links and sessions. */
function stubStripe() {
	stripe = { linkActive: true, sessions: [], keyValid: true, posts: [] };
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
			if (!stripe.keyValid) return json({ error: { message: "Invalid API Key" } }, 401);
			const path = new URL(url).pathname;
			const method = init.method ?? "GET";
			if (method === "POST") stripe.posts.push(`${path} ${decodeURIComponent(String(init.body))}`);
			if (path === "/v1/account")
				return json({ id: "acct_1", settings: { dashboard: { display_name: "Dawn" } } });
			if (path === "/v1/prices") return json({ id: "price_1" });
			if (path === "/v1/payment_links" && method === "GET") return json({ data: [] });
			if (path === "/v1/payment_links") {
				return json({ id: "plink_1", url: "https://buy.stripe.com/test_1", active: true });
			}
			if (path === "/v1/payment_links/plink_1") {
				if (method === "POST") stripe.linkActive = false;
				return json({
					id: "plink_1",
					url: "https://buy.stripe.com/test_1",
					active: stripe.linkActive,
				});
			}
			if (path === "/v1/checkout/sessions") return json({ data: stripe.sessions });
			return json({ error: { message: `No route ${path}` } }, 404);
		}),
	);
}

beforeEach(() => {
	database = openDatabase({ file: ":memory:", migrationsFolder });
	repos = createRepositories(database.db, { today: () => "2026-11-20" });
	repos.profile.save({ name: "Dawn Studio", defaultCurrency: "EUR", paymentTermsDays: 14 });
	commands = [];
	integrations = new Integrations({ repos, isOpen: true } as WorkspaceManager, (command) =>
		commands.push(command),
	);
	stubStripe();
});

afterEach(() => {
	database.close();
	vi.unstubAllGlobals();
});

afterAll(() => rmSync(userData, { recursive: true, force: true }));

const issuedInvoice = () => {
	const client = repos.clients.create({ name: "Halden", currency: "EUR" });
	const draft = repos.invoices.createDraft({ clientId: client.id });
	repos.invoices.updateDraft(draft.id, {
		...draft,
		items: [{ description: "Design", quantity: 1_000, unitPrice: 76_000 }],
	});
	return repos.invoices.issue(draft.id);
};

const connectStripe = () =>
	integrations.connect({ provider: "stripe", values: { apiKey: "rk_test_1234567890abcdef" } });

const paidSession = (id: string, amount: number) => ({
	id,
	status: "complete",
	payment_status: "paid",
	amount_total: amount,
	created: 1_795_000_000,
});

describe("integrations runtime", () => {
	it("checks a key before saving it, and keeps it out of the database", async () => {
		const connection = await connectStripe();
		expect(connection).toMatchObject({
			providerName: "Stripe",
			label: "Dawn",
			status: "connected",
			statusMessage: "Test mode",
			needsSecrets: false,
		});
		const row = repos.integrations.get(connection.id);
		expect(JSON.stringify(row)).not.toContain("rk_test_");
		const stored = readFileSync(join(userData, "integration-secrets.bin"), "utf8");
		expect(JSON.parse(stored)[row.secretRef]).toEqual({ apiKey: "rk_test_1234567890abcdef" });

		stripe.keyValid = false;
		await expect(
			integrations.connect({ provider: "stripe", values: { apiKey: "rk_test_bad0000000000" } }),
		).rejects.toThrow(/didn't accept/);
		expect(repos.integrations.list()).toHaveLength(1);
	});

	it("rejects settings that don't fit the provider, by field", async () => {
		await expect(
			integrations.connect({ provider: "stripe", values: { apiKey: "pk_live_nope" } }),
		).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ["apiKey"] })] });
	});

	it("makes one link for the balance and reuses it", async () => {
		await connectStripe();
		const invoice = issuedInvoice();
		const link = await integrations.createPaymentLink(invoice.id);
		expect(link).toMatchObject({
			amount: 76_000,
			status: "active",
			url: "https://buy.stripe.com/test_1",
		});
		expect((await integrations.createPaymentLink(invoice.id)).id).toBe(link.id);
		expect(stripe.posts.filter((post) => post.startsWith("/v1/payment_links"))).toHaveLength(1);
		expect(repos.invoices.events(invoice.id).map((e) => e.type)).toContain("paymentLinkCreated");
	});

	it("records a paid link, marks the invoice paid and tells the window", async () => {
		await connectStripe();
		const invoice = issuedInvoice();
		const link = await integrations.createPaymentLink(invoice.id);
		stripe.sessions = [paidSession("cs_1", 76_000)];
		stripe.linkActive = false; // Stripe switches a one-payment link off itself.

		await integrations.syncAll();
		expect(repos.invoices.get(invoice.id).status).toBe("paid");
		expect(repos.paymentLinks.get(link.id).status).toBe("paid");
		expect(commands).toEqual([
			{
				type: "payments.synced",
				invoices: [{ id: invoice.id, number: invoice.number, paid: true }],
			},
		]);

		// Checking again records nothing new.
		await integrations.syncInvoice(invoice.id, { force: true });
		expect(repos.invoices.payments(invoice.id)).toHaveLength(1);
	});

	it("switches the link off when the invoice is paid another way", async () => {
		await connectStripe();
		const invoice = issuedInvoice();
		const link = await integrations.createPaymentLink(invoice.id);
		repos.invoices.markPaid(invoice.id);

		await integrations.syncInvoice(invoice.id, { force: true });
		expect(stripe.linkActive).toBe(false);
		expect(repos.paymentLinks.get(link.id).status).toBe("inactive");
		expect(repos.invoices.events(invoice.id).at(-1)).toMatchObject({
			type: "paymentLinkDeactivated",
			payload: { reason: "The invoice was paid" },
		});
	});

	it("retires a link whose amount no longer matches the balance", async () => {
		await connectStripe();
		const invoice = issuedInvoice();
		const first = await integrations.createPaymentLink(invoice.id);
		repos.invoices.recordPayment(invoice.id, { amount: 26_000, date: "2026-11-20" });

		await integrations.syncInvoice(invoice.id, { force: true });
		expect(repos.paymentLinks.get(first.id).status).toBe("inactive");
		expect(integrations.paymentLink(invoice.id)).toBeNull();
	});

	it("marks the connection broken when the key stops working", async () => {
		const connection = await connectStripe();
		const invoice = issuedInvoice();
		await integrations.createPaymentLink(invoice.id);
		stripe.keyValid = false;

		await expect(integrations.syncInvoice(invoice.id, { force: true })).rejects.toThrow(
			/didn't accept/,
		);
		expect(repos.integrations.get(connection.id)).toMatchObject({ status: "error" });
	});

	it("asks for the key again when it isn't on this computer", async () => {
		const connection = await connectStripe();
		await integrations.disconnect(connection.id);
		const restored = repos.integrations.create({
			provider: "stripe",
			label: "From a backup",
			config: {},
			secretRef: "missing",
			status: "connected",
		});
		expect((await integrations.list()).find((c) => c.id === restored.id)?.needsSecrets).toBe(true);
		await expect(integrations.check(restored.id)).rejects.toThrow(
			/isn't signed in on this computer/,
		);
	});
});

describe("sign-in connections", () => {
	let resend: { calls: string[]; refreshOk: boolean; issued: number };

	beforeEach(() => {
		resend = { calls: [], refreshOk: true, issued: 0 };
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit = {}) => {
				const path = new URL(url).pathname;
				const form = new URLSearchParams(String(init.body ?? ""));
				resend.calls.push(`${path} ${form.get("grant_type") ?? form.get("token") ?? ""}`);
				if (path === "/oauth/token") {
					if (form.get("grant_type") === "refresh_token" && !resend.refreshOk) {
						return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
					}
					resend.issued++;
					return new Response(
						JSON.stringify({
							access_token: `jwt-access-${resend.issued}`,
							refresh_token: `refresh-${resend.issued}`,
							expires_in: 900,
						}),
					);
				}
				if (path === "/oauth/revoke") return new Response(null, { status: 200 });
				return new Response("{}", { status: 404 });
			}),
		);
	});

	afterEach(() => vi.useRealTimers());

	const stored = (secretRef: string) =>
		JSON.parse(readFileSync(join(userData, "integration-secrets.bin"), "utf8"))[secretRef];

	const signIn = () =>
		integrations.signIn({
			provider: "resend",
			values: { fromAddress: "billing@studio.com" },
		});

	it("signs in, keeping the refresh token beside the access token", async () => {
		const connection = await signIn();
		expect(connection).toMatchObject({
			label: "billing@studio.com",
			via: "signIn",
			status: "connected",
			statusMessage: "The sending domain is checked on the first send",
		});
		const row = repos.integrations.get(connection.id);
		expect(row.config).toEqual({ fromAddress: "billing@studio.com", fromName: "" });
		await vi.waitFor(() =>
			expect(stored(row.secretRef)).toMatchObject({
				apiKey: "jwt-access-1",
				_oauth: { refreshToken: "refresh-1", expiresAt: expect.any(Number) },
			}),
		);
		expect(resend.calls).toEqual(["/oauth/token authorization_code"]);
	});

	it("checks typed settings before opening the browser", async () => {
		await expect(
			integrations.signIn({ provider: "resend", values: { fromAddress: "nope" } }),
		).rejects.toMatchObject({ issues: [expect.objectContaining({ path: ["fromAddress"] })] });
		expect(resend.calls).toEqual([]);
	});

	it("refreshes an expiring token once, storing the rotated refresh token", async () => {
		const connection = await signIn();
		const { secretRef } = repos.integrations.get(connection.id);
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(Date.now() + 15 * 60 * 1000);

		await Promise.all([integrations.check(connection.id), integrations.check(connection.id)]);
		expect(resend.calls.filter((call) => call.includes("refresh_token"))).toHaveLength(1);
		await vi.waitFor(() =>
			expect(stored(secretRef)).toMatchObject({
				apiKey: "jwt-access-2",
				_oauth: { refreshToken: "refresh-2" },
			}),
		);
	});

	it("marks the connection when the sign-in has ended, and editing keeps the sign-in", async () => {
		const connection = await signIn();
		const updated = await integrations.update({
			id: connection.id,
			values: { fromAddress: "billing@studio.com", fromName: "Billing" },
		});
		expect(updated.via).toBe("signIn");

		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(Date.now() + 15 * 60 * 1000);
		resend.refreshOk = false;
		await expect(integrations.check(connection.id)).rejects.toThrow(/Sign in again/);
		expect(repos.integrations.get(connection.id)).toMatchObject({ status: "error" });

		// Signing in again fixes the same connection.
		resend.refreshOk = true;
		const again = await integrations.signIn({
			provider: "resend",
			connectionId: connection.id,
			values: {},
		});
		expect(again).toMatchObject({ id: connection.id, status: "connected" });
		expect(repos.integrations.get(connection.id).config).toMatchObject({ fromName: "Billing" });
	});

	it("revokes the grant when disconnected", async () => {
		const connection = await signIn();
		await integrations.disconnect(connection.id);
		expect(resend.calls).toContain("/oauth/revoke refresh-1");
		expect(repos.integrations.list()).toEqual([]);
	});
});
