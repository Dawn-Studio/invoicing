import type { z } from "zod";

/**
 * The integration framework. Every provider (an email service, Stripe, Slack) implements
 * `IntegrationProvider`; the app only ever talks to that interface, so adding a provider
 * doesn't touch the invoice code. Providers run in the main process only: they get the
 * secrets, the rendered PDF and the invoice facts they need, and return plain results.
 *
 * This file has no runtime imports, so the renderer can import the descriptive types.
 */

/** What a provider can do. The UI is driven by these, not by provider names. */
export type Capability = "deliver" | "payment-link" | "payment-status";

/** How a delivery provider addresses people: an email address, or a chat channel/person. */
export type DeliveryKind = "email" | "chat";

/** One field of a provider's connect form. Secret fields go to the keychain, never SQLite. */
export interface FieldSpec {
	name: string;
	label: string;
	kind: "text" | "email" | "number" | "password" | "select";
	secret?: boolean;
	/** Optional fields may be left empty. */
	optional?: boolean;
	placeholder?: string;
	help?: string;
	options?: { value: string; label: string }[];
	default?: string | number;
}

/** Everything the app shows about a provider before and after connecting it. */
export interface ProviderInfo {
	id: string;
	name: string;
	/** One line under the name. */
	description: string;
	capabilities: Capability[];
	/** Set for providers with "deliver". */
	deliveryKind?: DeliveryKind;
	/**
	 * Settings and, for providers that take a pasted key, the key fields. With browser sign-in
	 * the secret fields are only the "use a key instead" path.
	 */
	fields: FieldSpec[];
	/** Short steps for getting the key or token, shown in the connect dialog. */
	setup: string[];
	docsUrl: string;
	/** Browser sign-in ("Sign in with Slack"), when the provider offers it. */
	signIn: {
		label: string;
		/** This build has the app's registration with the service (see oauth-clients.ts). */
		available: boolean;
		/** What happens, in a sentence, shown under the button. */
		note?: string;
	} | null;
}

/** What a connection is made of when a provider uses it. */
export interface Connection<Config, Secrets> {
	config: Config;
	secrets: Secrets;
}

/** A successful check. Failures throw `IntegrationError`. */
export interface HealthCheck {
	/** Who the connection acts as, e.g. "billing@studio.com" or "Acme on Slack". */
	account: string;
	/** Anything worth knowing, e.g. "Test mode". */
	note?: string;
}

export interface Attachment {
	fileName: string;
	contentType: string;
	content: Uint8Array;
}

/** One invoice (or reminder) going out. Chat providers use `to` as the channel or person. */
export interface DeliveryContext {
	to: string;
	cc: string[];
	/** Email subject; chat providers use it as the file's title. */
	subject: string;
	body: string;
	attachment: Attachment;
	/** The business name, used when a provider's sender name isn't set. */
	senderName: string;
	signal?: AbortSignal;
}

export interface DeliveryResult {
	/** The provider's message (or file) id, when it gives one. */
	id: string | null;
}

/** A Slack channel or person that can receive messages. */
export interface Destination {
	id: string;
	name: string;
	kind: "channel" | "person";
}

export interface PaymentContext {
	invoiceId: string;
	number: string;
	currency: string;
	/** Minor units of `currency`: what the client pays. */
	amount: number;
	clientName: string;
	businessName: string;
}

export interface CreatedPaymentLink {
	externalId: string;
	url: string;
}

/** A payment the provider saw for a link. */
export interface ProviderPayment {
	/** Unique per payment, across providers ("stripe:cs_…"). */
	reference: string;
	/** Minor units of the invoice currency. */
	amount: number;
	/** ISO date the payment was made. */
	date: string;
	method: string;
}

export interface PaymentLinkStatus {
	/** The link still accepts payments. */
	active: boolean;
	payments: ProviderPayment[];
}

export interface PaymentLinkRef {
	externalId: string;
	currency: string;
}

export interface IntegrationProvider<Config = unknown, Secrets = unknown> {
	/** What the app shows; `signIn` is filled in from `oauth`. */
	info: Omit<ProviderInfo, "signIn">;
	/** Browser sign-in; absent for providers that only take a pasted key. */
	oauth?: OAuthSpec;
	/** Non-secret settings, stored in the workspace database. */
	configSchema: z.ZodType<Config>;
	/** Keys and tokens, stored in the OS keychain. */
	secretsSchema: z.ZodType<Secrets>;
	/** Checks the connection works; throws `IntegrationError` with a reason when it doesn't. */
	test(connection: Connection<Config, Secrets>): Promise<HealthCheck>;
	/** Sends a message with the invoice PDF. */
	deliver?(
		connection: Connection<Config, Secrets>,
		delivery: DeliveryContext,
	): Promise<DeliveryResult>;
	/** Channels and people a chat provider can send to. */
	destinations?(connection: Connection<Config, Secrets>): Promise<Destination[]>;
	createPaymentLink?(
		connection: Connection<Config, Secrets>,
		payment: PaymentContext,
	): Promise<CreatedPaymentLink>;
	syncPaymentStatus?(
		connection: Connection<Config, Secrets>,
		link: PaymentLinkRef,
	): Promise<PaymentLinkStatus>;
	/** Stops a link accepting payments (the invoice was paid another way, or voided). */
	deactivatePaymentLink?(
		connection: Connection<Config, Secrets>,
		link: PaymentLinkRef,
	): Promise<void>;
}

/** The app's own registration with a service; public clients have no real secret. */
export interface OAuthClient {
	clientId: string;
	/** Google's desktop clients ship a "secret" that isn't confidential; others have none. */
	clientSecret?: string;
}

/** The parts of a token endpoint answer the app keeps. */
export interface OAuthTokens {
	accessToken: string;
	refreshToken: string | null;
	/** Seconds the access token lives; null when it doesn't expire. */
	expiresIn: number | null;
}

/**
 * Browser sign-in: OAuth 2 authorization code with PKCE and a loopback redirect, no secret
 * of ours involved. The app runs the browser part; the provider says where to go and what
 * to make of the answer. The access token is stored in the secret field `tokenField`, so
 * the provider uses it exactly like a pasted key.
 */
export interface OAuthSpec {
	/** The button, e.g. "Sign in with Slack". */
	label: string;
	/** What happens, in a sentence, shown under the button. */
	note?: string;
	client: OAuthClient | null;
	authorizeUrl: string;
	tokenUrl: string;
	scopes: string[];
	/** Query parameter the scopes go in; Slack takes user scopes in "user_scope". */
	scopeParam?: string;
	/** Extra authorize parameters, e.g. Google's access_type=offline. */
	extraParams?: Record<string, string>;
	/**
	 * Where the browser comes back to. `port` is fixed for services that match the redirect
	 * exactly (Slack); others accept any loopback port.
	 */
	redirect: { host: "127.0.0.1" | "localhost"; path: string; port?: number };
	/** The secret field that holds the access token. */
	tokenField: string;
	/** Reads the tokens from the token endpoint's answer (default: standard OAuth fields). */
	readTokens?(body: Record<string, unknown>): OAuthTokens;
	/** Who signed in and settings to start with, from the answer (and API calls if needed). */
	describe(
		body: Record<string, unknown>,
		accessToken: string,
	): Promise<{ account: string; config?: Record<string, unknown> }>;
	/** Ends the grant at the service when the connection is removed (best effort). */
	revoke?(tokens: { accessToken: string; refreshToken: string | null }): Promise<void>;
}

/** Why an integration call failed, in words the user can act on. */
export type IntegrationErrorKind = "auth" | "permission" | "config" | "network" | "provider";
