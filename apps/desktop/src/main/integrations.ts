import { randomUUID } from "node:crypto";
import { DomainError, type IntegrationConnection, type PaymentLink } from "@dawnstudio/core";
import type { Repositories } from "@dawnstudio/db";
import {
	authorizeUrl,
	type Connection,
	exchangeCode,
	getProvider,
	IntegrationError,
	type IntegrationProvider,
	PROVIDERS,
	providerInfos,
	refreshTokens,
} from "@dawnstudio/integrations";
import { z } from "zod";
import type { AppCommand } from "../shared/api";
import type {
	DeliveryDefaults,
	Input,
	IntegrationConnectionView,
	ParsedInput,
} from "../shared/contract";
import { pkce, randomToken, signInWithBrowser } from "./assistant/loopback";
import { invoicePdf } from "./email";
import { secureStore } from "./secure-store";
import type { WorkspaceManager } from "./workspaces";

/**
 * The integrations runtime. Connections (non-secret settings) live in the workspace database;
 * their keys and tokens live in this computer's keychain, keyed by `secretRef`, so neither
 * the renderer nor a backup ever sees them. Every provider call happens here: the renderer
 * asks "send invoice X through connection Y", and the result lands in the invoice's activity.
 *
 * Connections come from a pasted key or from browser sign-in (OAuth with PKCE and a loopback
 * redirect, no secret of ours). Sign-in tokens are stored like keys, under the provider's
 * token field, with the refresh token beside them; they're refreshed shortly before use.
 *
 * Payment status is pulled, not pushed (a desktop app can't receive webhooks): shortly after
 * launch, every 15 minutes, when an invoice with a link is opened, and after a payment or
 * void changes an invoice that has one.
 */

const secrets = secureStore(
	"integration-secrets.bin",
	z.record(z.string(), z.record(z.string(), z.unknown())),
);

/** Beside a sign-in's access token: how to renew it. */
const OAUTH_KEY = "_oauth";
const oauthMeta = z.object({
	refreshToken: z.string().nullable(),
	/** Unix ms; null when the token doesn't expire. */
	expiresAt: z.number().nullable(),
});
type OAuthMeta = z.infer<typeof oauthMeta>;
const readOAuth = (stored: Record<string, unknown> | undefined): OAuthMeta | null =>
	oauthMeta.safeParse(stored?.[OAUTH_KEY]).data ?? null;
/** Refresh a token this long before it runs out. */
const REFRESH_MARGIN_MS = 60 * 1000;

const DELIVERY_KEY = "delivery.last";
const SYNC_EVERY_MS = 15 * 60 * 1000;
/** Opening an invoice re-checks its link at most this often. */
const RECHECK_AFTER_MS = 20 * 1000;

const findProvider = (id: string) => PROVIDERS.find((provider) => provider.info.id === id) ?? null;

/** Provider errors become domain errors the renderer shows as they are. */
const asDomainError = (error: IntegrationError) =>
	new DomainError(error.kind === "config" ? "VALIDATION" : "INVALID_STATE", error.message);

interface Loaded {
	row: IntegrationConnection;
	provider: IntegrationProvider;
	connection: Connection<unknown, unknown>;
}

export class Integrations {
	private inflight = new Map<string, Promise<boolean>>();
	private refreshing = new Map<string, Promise<Record<string, unknown>>>();
	private syncingAll: Promise<void> | null = null;

	constructor(
		private readonly workspaces: WorkspaceManager,
		private readonly notify: (command: AppCommand) => void,
	) {}

	/** Starts the background payment checks. */
	start() {
		setTimeout(() => void this.syncAll(), 10_000).unref();
		setInterval(() => void this.syncAll(), SYNC_EVERY_MS).unref();
	}

	providers = () => providerInfos();

	async list(): Promise<IntegrationConnectionView[]> {
		await secrets.load();
		return this.workspaces.repos.integrations
			.list()
			.filter((row) => findProvider(row.provider))
			.map((row) => this.view(row));
	}

	async connect({
		provider: id,
		label,
		values,
	}: ParsedInput<"integrations.connect">): Promise<IntegrationConnectionView> {
		const repos = this.workspaces.repos;
		const provider = this.provider(id);
		const { connection } = this.parse(provider, values, {}, {});
		const check = await this.attempt(repos, () => provider.test(connection));
		const secretRef = randomUUID();
		await secrets.load();
		await secrets.update({ [secretRef]: connection.secrets as Record<string, unknown> });
		const row = repos.integrations.create({
			provider: id,
			label: label || check.account,
			config: connection.config as Record<string, unknown>,
			secretRef,
			status: "connected",
			statusMessage: check.note ?? "",
			lastCheckedAt: Date.now(),
		});
		return this.view(row);
	}

	/**
	 * New settings are checked before they replace the old ones. Secret fields left empty keep
	 * what's stored (a sign-in stays a sign-in); a pasted key replaces it.
	 */
	async update({
		id,
		label,
		values,
	}: ParsedInput<"integrations.update">): Promise<IntegrationConnectionView> {
		const repos = this.workspaces.repos;
		await secrets.load();
		const row = repos.integrations.get(id);
		const provider = this.provider(row.provider);
		const stored = await this.freshSecrets(repos, row, provider);
		const { connection, newSecrets } = this.parse(provider, values, stored ?? {}, row.config);
		const check = await this.attempt(repos, () => provider.test(connection));
		if (newSecrets) {
			await secrets.update({ [row.secretRef]: connection.secrets as Record<string, unknown> });
		}
		repos.integrations.update(id, {
			label: label || row.label,
			config: connection.config as Record<string, unknown>,
		});
		return this.view(repos.integrations.setStatus(id, "connected", check.note ?? ""));
	}

	/**
	 * "Sign in with …": settings typed first are checked, the browser does the sign-in, and the
	 * connection is checked with the new token before it's saved. With `connectionId`, signs an
	 * existing connection in again (its token expired or was revoked).
	 */
	async signIn({
		provider: id,
		connectionId,
		label,
		values,
	}: ParsedInput<"integrations.signIn">): Promise<IntegrationConnectionView> {
		const repos = this.workspaces.repos;
		const provider = this.provider(id);
		const spec = provider.oauth;
		if (!spec?.client) {
			throw new DomainError(
				"VALIDATION",
				`Signing in with ${provider.info.name} isn't available in this build`,
			);
		}
		const existing = connectionId ? repos.integrations.get(connectionId) : null;
		if (existing && existing.provider !== id) {
			throw new DomainError("VALIDATION", "That connection belongs to another service");
		}
		const typed = this.configValues(provider, values, existing?.config ?? {});
		this.checkTypedSettings(provider, typed);

		const { verifier, challenge } = pkce();
		const state = randomToken();
		const { params, redirectUri } = await signInWithBrowser({
			host: spec.redirect.host,
			path: spec.redirect.path,
			preferredPort: spec.redirect.port,
			strictPort: spec.redirect.port !== undefined,
			authorizeUrl: (redirect) => authorizeUrl(spec, { redirectUri: redirect, state, challenge }),
		});
		if (params.get("state") !== state) {
			throw new DomainError("VALIDATION", "Sign-in didn't match. Try again.");
		}
		const error = params.get("error");
		if (error) {
			throw new DomainError(
				"VALIDATION",
				error === "access_denied"
					? "Sign-in was cancelled"
					: `${provider.info.name} sign-in failed: ${params.get("error_description") ?? error}`,
			);
		}
		const code = params.get("code");
		if (!code) throw new DomainError("VALIDATION", "Sign-in didn't finish. Try again.");

		const name = provider.info.name;
		const { body, tokens } = await this.attempt(repos, () =>
			exchangeCode(spec, name, { code, redirectUri, verifier }),
		);
		const who = await this.attempt(repos, () => spec.describe(body, tokens.accessToken));
		const config = provider.configSchema.parse({ ...typed, ...who.config });
		const tokenSecrets = provider.secretsSchema.parse({ [spec.tokenField]: tokens.accessToken });
		const check = await this.attempt(repos, () => provider.test({ config, secrets: tokenSecrets }));
		const stored = {
			...(tokenSecrets as Record<string, unknown>),
			[OAUTH_KEY]: {
				refreshToken: tokens.refreshToken,
				expiresAt: tokens.expiresIn ? Date.now() + tokens.expiresIn * 1000 : null,
			} satisfies OAuthMeta,
		};
		await secrets.load();
		if (existing) {
			await secrets.update({ [existing.secretRef]: stored });
			repos.integrations.update(existing.id, {
				label: label || existing.label,
				config: config as Record<string, unknown>,
			});
			return this.view(repos.integrations.setStatus(existing.id, "connected", check.note ?? ""));
		}
		const secretRef = randomUUID();
		await secrets.update({ [secretRef]: stored });
		const row = repos.integrations.create({
			provider: id,
			label: label || who.account || check.account,
			config: config as Record<string, unknown>,
			secretRef,
			status: "connected",
			statusMessage: check.note ?? "",
			lastCheckedAt: Date.now(),
		});
		return this.view(row);
	}

	async check(id: string): Promise<IntegrationConnectionView> {
		const repos = this.workspaces.repos;
		const { row, provider, connection } = await this.load(repos, id);
		try {
			const check = await provider.test(connection);
			return this.view(repos.integrations.setStatus(id, "connected", check.note ?? ""));
		} catch (error) {
			if (!(error instanceof IntegrationError)) throw error;
			// A connection that's offline isn't broken; report it without marking it.
			if (!error.breaksConnection) throw asDomainError(error);
			return this.view(repos.integrations.setStatus(row.id, "error", error.message));
		}
	}

	async disconnect(id: string): Promise<void> {
		const repos = this.workspaces.repos;
		const row = repos.integrations.get(id);
		await secrets.load();
		const stored = secrets.read()[row.secretRef];
		const oauth = readOAuth(stored);
		const spec = findProvider(row.provider)?.oauth;
		repos.integrations.delete(id);
		await secrets.update({ [row.secretRef]: undefined });
		// Ends the grant at the service too, so the app no longer shows up there as connected.
		const accessToken = spec ? stored?.[spec.tokenField] : undefined;
		if (oauth && spec?.revoke && typeof accessToken === "string") {
			await spec
				.revoke({ accessToken, refreshToken: oauth.refreshToken })
				.catch((error) => console.warn("Couldn't revoke the sign-in", error));
		}
	}

	/** Before a workspace is deleted: removes every connection's secrets and ends its sign-ins. */
	async disconnectAll(): Promise<void> {
		for (const row of this.workspaces.repos.integrations.list()) {
			await this.disconnect(row.id).catch((error) =>
				console.warn("Couldn't disconnect an integration", error),
			);
		}
	}

	async destinations(id: string) {
		const repos = this.workspaces.repos;
		const { row, provider, connection } = await this.load(repos, id);
		if (!provider.destinations) return [];
		return this.attempt(
			repos,
			() => provider.destinations?.(connection) ?? Promise.resolve([]),
			row,
		);
	}

	deliveryDefaults(): DeliveryDefaults {
		const saved = this.workspaces.repos.settings.get<Partial<DeliveryDefaults>>(DELIVERY_KEY);
		return { method: saved?.method ?? null, destinations: saved?.destinations ?? {} };
	}

	/** Remembers how an invoice went out, so the next one starts there. */
	rememberDelivery(method: string, destination?: { id: string; label: string }) {
		const repos = this.workspaces.repos;
		const current = this.deliveryDefaults();
		repos.settings.set(DELIVERY_KEY, {
			method,
			destinations: destination
				? { ...current.destinations, [method]: destination }
				: current.destinations,
		} satisfies DeliveryDefaults);
	}

	async deliver(input: ParsedInput<"integrations.deliver">): Promise<{ to: string }> {
		const repos = this.workspaces.repos;
		const { row, provider, connection } = await this.load(repos, input.connectionId);
		if (!provider.deliver) {
			throw new DomainError("VALIDATION", `${provider.info.name} can't send invoices`);
		}
		const chat = provider.info.deliveryKind === "chat";
		if (!chat && !z.email().safeParse(input.to).success) {
			throw new DomainError("VALIDATION", "Enter a valid email");
		}
		const pdf = await invoicePdf(repos, input.id);
		await this.attempt(
			repos,
			() =>
				provider.deliver?.(connection, {
					to: input.to,
					cc: chat ? [] : input.cc,
					subject: input.subject,
					body: input.body,
					attachment: {
						fileName: pdf.fileName,
						contentType: "application/pdf",
						content: pdf.content,
					},
					senderName: pdf.invoice.snapshot.issuer.name,
				}) ?? Promise.resolve(null),
			row,
		);
		const to = input.toLabel || input.to;
		repos.invoices.recordSent(input.id, {
			to,
			reminder: input.reminder,
			via: provider.info.name,
		});
		this.rememberDelivery(row.id, chat ? { id: input.to, label: to } : undefined);
		return { to };
	}

	paymentLink(invoiceId: string): PaymentLink | null {
		return this.workspaces.repos.paymentLinks.activeFor(invoiceId);
	}

	async createPaymentLink(invoiceId: string): Promise<PaymentLink> {
		const repos = this.workspaces.repos;
		const invoice = repos.invoices.get(invoiceId);
		const balance = invoice.total - invoice.amountPaid;
		if (invoice.status !== "issued" || !invoice.snapshot || !invoice.number || balance <= 0) {
			throw new DomainError(
				"INVALID_STATE",
				"Only open invoices with a balance can get a payment link",
			);
		}
		const existing = repos.paymentLinks.activeFor(invoiceId);
		if (existing && existing.amount === balance) return existing;

		const row = repos.integrations
			.list()
			.find((candidate) =>
				findProvider(candidate.provider)?.info.capabilities.includes("payment-link"),
			);
		if (!row) {
			throw new DomainError("INVALID_STATE", "Connect Stripe in Settings → Integrations first");
		}
		const { provider, connection } = await this.load(repos, row.id);
		if (existing) await this.retire(repos, existing, "inactive", "The balance changed");
		const created = await this.attempt(
			repos,
			() =>
				provider.createPaymentLink?.(connection, {
					invoiceId,
					number: invoice.number ?? "",
					currency: invoice.currency,
					amount: balance,
					clientName: invoice.snapshot?.client.name ?? "",
					businessName: invoice.snapshot?.issuer.name ?? "",
				}) ?? Promise.reject(new IntegrationError("config", "This connection can't make links")),
			row,
		);
		const link = repos.paymentLinks.create({
			invoiceId,
			connectionId: row.id,
			provider: row.provider,
			externalId: created.externalId,
			url: created.url,
			amount: balance,
			currency: invoice.currency,
		});
		repos.invoices.recordPaymentLink(invoiceId, "paymentLinkCreated", {
			provider: provider.info.name,
			url: created.url,
		});
		return link;
	}

	/** Switches a link off (at the provider too, when its connection is still here). */
	async deactivatePaymentLink(id: string): Promise<void> {
		const repos = this.workspaces.repos;
		const link = repos.paymentLinks.get(id);
		if (link.status !== "active") return;
		await this.retire(repos, link, "inactive", "", { strict: true });
	}

	/** Checks an invoice's links now; true when a new payment was recorded. */
	async syncInvoice(invoiceId: string, { force = false } = {}): Promise<boolean> {
		const repos = this.workspaces.repos;
		const links = repos.paymentLinks
			.forInvoice(invoiceId)
			.filter((link) => link.status === "active")
			.filter(
				(link) =>
					force || !link.lastCheckedAt || Date.now() - link.lastCheckedAt > RECHECK_AFTER_MS,
			);
		let recorded = false;
		for (const link of links) {
			if (await this.syncLink(repos, link)) recorded = true;
		}
		return recorded;
	}

	/** After a payment, void or the like: the invoice's link may need switching off. */
	afterInvoiceChange(ids: string[]) {
		const repos = this.workspaces.repos;
		for (const id of ids) {
			if (!repos.paymentLinks.activeFor(id)) continue;
			this.syncInvoice(id, { force: true }).catch((error) =>
				console.warn("Couldn't update the payment link", error),
			);
		}
	}

	/** The background check of every active link in the open workspace. */
	syncAll(): Promise<void> {
		if (!this.workspaces.isOpen) return Promise.resolve();
		this.syncingAll ??= (async () => {
			const repos = this.workspaces.repos;
			await secrets.load();
			const paid: { id: string; number: string; paid: boolean }[] = [];
			for (const link of repos.paymentLinks.active()) {
				try {
					if (await this.syncLink(repos, link)) {
						const invoice = repos.invoices.get(link.invoiceId);
						paid.push({
							id: invoice.id,
							number: invoice.number ?? "",
							paid: invoice.status === "paid",
						});
					}
				} catch (error) {
					console.warn("Payment link check failed", error);
				}
			}
			if (paid.length > 0) this.notify({ type: "payments.synced", invoices: paid });
		})().finally(() => {
			this.syncingAll = null;
		});
		return this.syncingAll;
	}

	private syncLink(repos: Repositories, link: PaymentLink): Promise<boolean> {
		const running = this.inflight.get(link.id);
		if (running) return running;
		const work = this.checkLink(repos, link).finally(() => this.inflight.delete(link.id));
		this.inflight.set(link.id, work);
		return work;
	}

	private async checkLink(repos: Repositories, link: PaymentLink): Promise<boolean> {
		const row = link.connectionId ? repos.integrations.find(link.connectionId) : null;
		if (!row) return false; // Its connection was removed: nothing to ask.
		const { provider, connection } = await this.load(repos, row.id);
		if (!provider.syncPaymentStatus) return false;
		const status = await this.attempt(
			repos,
			() =>
				provider.syncPaymentStatus?.(connection, {
					externalId: link.externalId,
					currency: link.currency,
				}) ?? Promise.resolve({ active: true, payments: [] }),
			row,
		);
		let recorded = false;
		for (const payment of status.payments) {
			if (repos.invoices.recordProviderPayment(link.invoiceId, payment)) recorded = true;
		}
		repos.paymentLinks.markChecked(link.id);

		const invoice = repos.invoices.get(link.invoiceId);
		const balance = invoice.total - invoice.amountPaid;
		if (invoice.status === "paid" && recorded) {
			await this.retire(repos, link, "paid", "", { remote: status.active });
		} else if (invoice.status !== "issued") {
			await this.retire(
				repos,
				link,
				"inactive",
				invoice.status === "void" ? "The invoice was voided" : "The invoice was paid",
				{ remote: status.active },
			);
		} else if (!status.active) {
			await this.retire(repos, link, "inactive", "Switched off at the provider", { remote: false });
		} else if (link.amount !== balance) {
			await this.retire(repos, link, "inactive", "The balance changed");
		}
		return recorded;
	}

	/**
	 * Marks a link paid or inactive, switching it off at the provider first. Best effort unless
	 * `strict`: a link that can't be reached is still retired here, so it isn't sent again.
	 */
	private async retire(
		repos: Repositories,
		link: PaymentLink,
		status: "paid" | "inactive",
		reason: string,
		{ remote = true, strict = false } = {},
	) {
		const row = link.connectionId ? repos.integrations.find(link.connectionId) : null;
		if (remote && row) {
			try {
				const { provider, connection } = await this.load(repos, row.id);
				await this.attempt(
					repos,
					() =>
						provider.deactivatePaymentLink?.(connection, {
							externalId: link.externalId,
							currency: link.currency,
						}) ?? Promise.resolve(),
					row,
				);
			} catch (error) {
				if (strict) throw error;
				console.warn("Couldn't switch the payment link off", error);
			}
		}
		repos.paymentLinks.setStatus(link.id, status);
		if (status === "inactive") {
			repos.invoices.recordPaymentLink(link.invoiceId, "paymentLinkDeactivated", {
				provider: findProvider(link.provider)?.info.name ?? link.provider,
				...(reason ? { reason } : {}),
			});
		}
	}

	private provider(id: string): IntegrationProvider {
		try {
			return getProvider(id);
		} catch (error) {
			throw error instanceof IntegrationError ? asDomainError(error) : error;
		}
	}

	/**
	 * The settings from a form: `saved` with the typed fields on top. A field left empty goes
	 * back to its default.
	 */
	private configValues(
		provider: IntegrationProvider,
		values: Input<"integrations.connect">["values"],
		saved: Record<string, unknown>,
	): Record<string, unknown> {
		const config: Record<string, unknown> = { ...saved };
		for (const field of provider.info.fields) {
			if (field.secret || !(field.name in values)) continue;
			const value = values[field.name];
			if (value === undefined || value === "") delete config[field.name];
			else config[field.name] = value;
		}
		return config;
	}

	/**
	 * Checks the settings the user typed before a sign-in, so a typo doesn't cost a trip to
	 * the browser. Settings the sign-in fills in (the account's address) aren't checked yet.
	 */
	private checkTypedSettings(provider: IntegrationProvider, typed: Record<string, unknown>) {
		const parsed = provider.configSchema.safeParse(typed);
		if (parsed.success) return;
		const fields = new Set(provider.info.fields.map((field) => field.name));
		const issues = parsed.error.issues.filter((issue) => fields.has(String(issue.path[0])));
		if (issues.length > 0) throw new z.ZodError(issues);
	}

	/** Splits form values into checked settings and secrets; empty secrets keep `saved`. */
	private parse(
		provider: IntegrationProvider,
		values: Input<"integrations.connect">["values"],
		savedSecrets: Record<string, unknown>,
		savedConfig: Record<string, unknown>,
	): { connection: Connection<unknown, unknown>; newSecrets: boolean } {
		const typedSecrets: Record<string, unknown> = {};
		for (const field of provider.info.fields) {
			const value = values[field.name];
			if (field.secret && value !== undefined && value !== "") typedSecrets[field.name] = value;
		}
		const newSecrets = Object.keys(typedSecrets).length > 0;
		return {
			connection: {
				config: provider.configSchema.parse(this.configValues(provider, values, savedConfig)),
				secrets: provider.secretsSchema.parse(
					newSecrets ? { ...savedSecrets, ...typedSecrets } : savedSecrets,
				),
			},
			newSecrets,
		};
	}

	/**
	 * The stored secrets, with a sign-in's access token refreshed first when it's about to run
	 * out. One refresh per connection at a time: refresh tokens rotate, so two at once would
	 * end the sign-in.
	 */
	private async freshSecrets(
		repos: Repositories,
		row: IntegrationConnection,
		provider: IntegrationProvider,
	): Promise<Record<string, unknown> | undefined> {
		await secrets.load();
		const stored = secrets.read()[row.secretRef];
		const oauth = readOAuth(stored);
		const spec = provider.oauth;
		if (!stored || !oauth || !spec || oauth.expiresAt === null) return stored;
		if (oauth.expiresAt - Date.now() > REFRESH_MARGIN_MS || !oauth.refreshToken) return stored;
		const refreshToken = oauth.refreshToken;

		const running = this.refreshing.get(row.secretRef);
		if (running) return running;
		const work = (async () => {
			const { tokens } = await this.attempt(
				repos,
				() => refreshTokens(spec, provider.info.name, refreshToken),
				row,
			);
			const next = {
				...stored,
				[spec.tokenField]: tokens.accessToken,
				[OAUTH_KEY]: {
					refreshToken: tokens.refreshToken ?? refreshToken,
					expiresAt: tokens.expiresIn ? Date.now() + tokens.expiresIn * 1000 : null,
				} satisfies OAuthMeta,
			};
			await secrets.update({ [row.secretRef]: next });
			return next;
		})().finally(() => this.refreshing.delete(row.secretRef));
		this.refreshing.set(row.secretRef, work);
		return work;
	}

	/** A connection with its secrets, ready to use. */
	private async load(repos: Repositories, id: string): Promise<Loaded> {
		const row = repos.integrations.get(id);
		const provider = this.provider(row.provider);
		const parsed = provider.secretsSchema.safeParse(await this.freshSecrets(repos, row, provider));
		const config = provider.configSchema.safeParse(row.config);
		if (!parsed.success || !config.success) {
			throw new DomainError(
				"INVALID_STATE",
				`${provider.info.name} (${row.label}) isn't signed in on this computer. Reconnect it in Settings → Integrations.`,
			);
		}
		return { row, provider, connection: { config: config.data, secrets: parsed.data } };
	}

	/**
	 * Runs a provider call. A failure that means the connection is broken (bad key, missing
	 * permission) marks it so Settings shows why; a success clears an earlier error.
	 */
	private async attempt<T>(
		repos: Repositories,
		call: () => Promise<T>,
		row?: IntegrationConnection,
	): Promise<T> {
		try {
			const result = await call();
			if (row?.status === "error") repos.integrations.setStatus(row.id, "connected");
			return result;
		} catch (error) {
			if (!(error instanceof IntegrationError)) throw error;
			if (row && error.breaksConnection) {
				repos.integrations.setStatus(row.id, "error", error.message);
			}
			throw asDomainError(error);
		}
	}

	private view(row: IntegrationConnection): IntegrationConnectionView {
		const provider = this.provider(row.provider);
		return {
			id: row.id,
			provider: row.provider,
			providerName: provider.info.name,
			label: row.label,
			config: row.config,
			capabilities: provider.info.capabilities,
			deliveryKind: provider.info.deliveryKind ?? null,
			status: row.status,
			statusMessage: row.statusMessage,
			lastCheckedAt: row.lastCheckedAt,
			needsSecrets: !secrets.read()[row.secretRef],
			via: readOAuth(secrets.read()[row.secretRef]) ? "signIn" : "key",
		};
	}
}
