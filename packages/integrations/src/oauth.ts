import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import type { OAuthSpec, OAuthTokens } from "./types";

/**
 * The parts of browser sign-in that don't need a browser: the authorize URL, and the token
 * requests (code exchange and refresh). The main process runs the loopback redirect.
 */

export function authorizeUrl(
	spec: OAuthSpec,
	{ redirectUri, state, challenge }: { redirectUri: string; state: string; challenge: string },
): string {
	if (!spec.client) throw new IntegrationError("config", "Sign-in isn't set up in this build");
	const url = new URL(spec.authorizeUrl);
	const query = url.searchParams;
	query.set("client_id", spec.client.clientId);
	query.set("response_type", "code");
	query.set("redirect_uri", redirectUri);
	query.set(
		spec.scopeParam ?? "scope",
		spec.scopes.join(spec.scopeParam === "user_scope" ? "," : " "),
	);
	query.set("state", state);
	query.set("code_challenge", challenge);
	query.set("code_challenge_method", "S256");
	for (const [key, value] of Object.entries(spec.extraParams ?? {})) query.set(key, value);
	return url.href;
}

const standardTokens = z.object({
	access_token: z.string().min(1),
	refresh_token: z.string().optional(),
	expires_in: z.coerce.number().optional(),
});

/** Standard OAuth token fields. */
export function readStandardTokens(body: Record<string, unknown>): OAuthTokens {
	const parsed = standardTokens.safeParse(body);
	if (!parsed.success) {
		throw new IntegrationError("provider", "The sign-in answer had no access token. Try again.");
	}
	return {
		accessToken: parsed.data.access_token,
		refreshToken: parsed.data.refresh_token ?? null,
		expiresIn: parsed.data.expires_in ?? null,
	};
}

/** Codes meaning the saved sign-in is gone and the user has to sign in again. */
const SIGNED_OUT = new Set([
	"invalid_grant",
	"invalid_refresh_token",
	"token_expired",
	"token_revoked",
	"invalid_auth",
	"interaction_required",
]);

/** POSTs a form to the token endpoint; Slack answers 200 with `ok: false` on errors. */
async function tokenRequest(
	spec: OAuthSpec,
	service: string,
	form: Record<string, string>,
): Promise<{ body: Record<string, unknown>; tokens: OAuthTokens }> {
	if (!spec.client) throw new IntegrationError("config", "Sign-in isn't set up in this build");
	const params = new URLSearchParams({ ...form, client_id: spec.client.clientId });
	if (spec.client.clientSecret) params.set("client_secret", spec.client.clientSecret);
	const response = await request(service, spec.tokenUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
			Accept: "application/json",
		},
		body: params.toString(),
	});
	const json = await readJson(response);
	const body = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
	const error = typeof body.error === "string" ? body.error : null;
	if (!response.ok || error || body.ok === false) {
		const code = error ?? String(response.status);
		if (SIGNED_OUT.has(code)) {
			throw new IntegrationError("auth", `${service} ended the sign-in. Sign in again.`);
		}
		const detail = typeof body.error_description === "string" ? body.error_description : code;
		throw new IntegrationError("provider", `${service} sign-in failed: ${detail}`);
	}
	return { body, tokens: (spec.readTokens ?? readStandardTokens)(body) };
}

export const exchangeCode = (
	spec: OAuthSpec,
	service: string,
	{ code, redirectUri, verifier }: { code: string; redirectUri: string; verifier: string },
) =>
	tokenRequest(spec, service, {
		grant_type: "authorization_code",
		code,
		redirect_uri: redirectUri,
		code_verifier: verifier,
	});

export const refreshTokens = (spec: OAuthSpec, service: string, refreshToken: string) =>
	tokenRequest(spec, service, { grant_type: "refresh_token", refresh_token: refreshToken });

/** Claims of an ID token received straight from the token endpoint over TLS. */
export function idTokenClaims(idToken: unknown): Record<string, unknown> {
	if (typeof idToken !== "string") return {};
	try {
		const payload = idToken.split(".")[1] ?? "";
		const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
		return claims && typeof claims === "object" ? (claims as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}
