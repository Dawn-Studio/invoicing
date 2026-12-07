import MailComposer from "nodemailer/lib/mail-composer";
import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import { idTokenClaims } from "./oauth";
import { OAUTH_CLIENTS } from "./oauth-clients";
import { smtpMessage } from "./smtp";
import type { IntegrationProvider } from "./types";

/**
 * Gmail and Google Workspace: "Sign in with Google", then mail goes out through the Gmail API
 * from the signed-in address. Only the `gmail.send` scope is asked for (send, no reading).
 */

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

const configSchema = z.object({
	/** The signed-in address; Gmail sends from it. */
	email: z.email(),
	fromName: z.string().trim().max(120).default(""),
});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({ accessToken: z.string().min(10) });
type Secrets = z.infer<typeof secretsSchema>;

const errorBody = z.object({
	error: z.object({ message: z.string().optional(), status: z.string().optional() }).optional(),
});

/** Google API errors: 401 = signed out, 403 = a permission or policy refused it. */
export function googleError(status: number, body: unknown): IntegrationError {
	const message = errorBody.safeParse(body).data?.error?.message;
	if (status === 401) {
		return new IntegrationError("auth", "Google ended the sign-in. Sign in with Google again.");
	}
	if (status === 403) {
		return new IntegrationError(
			"permission",
			message
				? `Google refused: ${message}`
				: "Google didn't allow sending. Sign in again and allow sending email.",
		);
	}
	if (status === 429) {
		return new IntegrationError("provider", "Gmail's sending limit was reached. Try again later.");
	}
	return new IntegrationError(
		"provider",
		message ? `Gmail said: ${message}` : `Gmail answered with an error (${status}).`,
	);
}

const userinfo = z.object({ email: z.string() });

export const gmailProvider: IntegrationProvider<Config, Secrets> = {
	oauth: {
		label: "Sign in with Google",
		note: "Emails go out from your Gmail or Google Workspace address. The app can send email, not read it.",
		client: OAUTH_CLIENTS.google,
		authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
		tokenUrl: "https://oauth2.googleapis.com/token",
		scopes: ["openid", "email", "https://www.googleapis.com/auth/gmail.send"],
		// A refresh token every time, so a second sign-in replaces the first cleanly.
		extraParams: { access_type: "offline", prompt: "consent" },
		redirect: { host: "127.0.0.1", path: "/oauth/callback" },
		tokenField: "accessToken",
		describe: async (body) => {
			const email = idTokenClaims(body.id_token).email;
			if (typeof email !== "string") {
				throw new IntegrationError("provider", "Google didn't say which account signed in.");
			}
			return { account: email, config: { email } };
		},
		revoke: async ({ accessToken, refreshToken }) => {
			await request("Google", "https://oauth2.googleapis.com/revoke", {
				method: "POST",
				headers: { "Content-Type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams({ token: refreshToken ?? accessToken }).toString(),
			}).catch(() => {});
		},
	},
	info: {
		id: "gmail",
		name: "Gmail",
		description: "Send from your Gmail or Google Workspace address.",
		capabilities: ["deliver"],
		deliveryKind: "email",
		fields: [
			{
				name: "fromName",
				label: "From name",
				kind: "text",
				optional: true,
				help: "Leave empty to use your business name.",
			},
		],
		setup: [],
		docsUrl: "https://support.google.com/accounts/answer/13533235",
	},
	configSchema,
	secretsSchema,

	async test({ config, secrets }) {
		const response = await request("Google", "https://openidconnect.googleapis.com/v1/userinfo", {
			headers: { Authorization: `Bearer ${secrets.accessToken}` },
		});
		const body = await readJson(response);
		if (!response.ok) throw googleError(response.status, body);
		return { account: userinfo.safeParse(body).data?.email ?? config.email };
	},

	async deliver({ config, secrets }, delivery) {
		const message = smtpMessage({ fromAddress: config.email, fromName: config.fromName }, delivery);
		const raw = await new MailComposer(message).compile().build();
		const response = await request("Gmail", `${GMAIL}/messages/send`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${secrets.accessToken}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ raw: raw.toString("base64url") }),
			signal: delivery.signal,
		});
		const body = await readJson(response);
		if (!response.ok) throw googleError(response.status, body);
		return { id: z.object({ id: z.string() }).safeParse(body).data?.id ?? null };
	},
};
