import type { OAuthClient } from "./types";

/**
 * The app's own registrations with each service, for "Sign in with …". These are public
 * clients (PKCE, loopback redirect): nothing here is a real secret, so it can live in an
 * open-source repo. A service whose client id is empty offers no sign-in in this build;
 * Slack and Resend then fall back to a pasted key. Environment variables override the values
 * in development. See docs/integrations-oauth.md for how each one is registered.
 */

const value = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

const client = (clientId: string, clientSecret?: string): OAuthClient | null =>
	clientId ? { clientId, ...(clientSecret ? { clientSecret } : {}) } : null;

export const OAUTH_CLIENTS = {
	/** api.slack.com/apps → the "Invoicing" app (PKCE enabled, token rotation on). */
	slack: client(value("INVOICING_SLACK_CLIENT_ID", "")),
	/**
	 * Resend takes the URL of a client metadata document as the client id; the document is
	 * apps/web/public/oauth/resend.json, so it works once the site is live at that address.
	 */
	resend: client(value("INVOICING_RESEND_CLIENT_ID", "")),
	/** Google Cloud console → OAuth client of type "Desktop app". */
	google: client(
		value("INVOICING_GOOGLE_CLIENT_ID", ""),
		value("INVOICING_GOOGLE_CLIENT_SECRET", ""),
	),
	/** Microsoft Entra → app registration with "Mobile and desktop" redirect, public flows on. */
	microsoft: client(value("INVOICING_MICROSOFT_CLIENT_ID", "")),
};
