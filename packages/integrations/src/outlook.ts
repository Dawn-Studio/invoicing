import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import { idTokenClaims } from "./oauth";
import { OAUTH_CLIENTS } from "./oauth-clients";
import type { IntegrationProvider } from "./types";

/**
 * Outlook, Microsoft 365 and Outlook.com: "Sign in with Microsoft", then mail goes out through
 * Microsoft Graph (`Mail.Send`) from the signed-in mailbox and lands in its Sent folder.
 */

const AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0";
const GRAPH = "https://graph.microsoft.com/v1.0";

const configSchema = z.object({
	email: z.string().min(3),
	fromName: z.string().trim().max(120).default(""),
});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({ accessToken: z.string().min(10) });
type Secrets = z.infer<typeof secretsSchema>;

const errorBody = z.object({
	error: z.object({ code: z.string().optional(), message: z.string().optional() }).optional(),
});

export function graphError(status: number, body: unknown): IntegrationError {
	const error = errorBody.safeParse(body).data?.error;
	if (status === 401) {
		return new IntegrationError(
			"auth",
			"Microsoft ended the sign-in. Sign in with Microsoft again.",
		);
	}
	if (status === 403 || error?.code === "ErrorAccessDenied") {
		return new IntegrationError(
			"permission",
			"Microsoft didn't allow sending from this account. Your organisation may need to approve the app, or the account has no mailbox.",
		);
	}
	if (error?.code === "MailboxNotEnabledForRESTAPI") {
		return new IntegrationError(
			"config",
			"This Microsoft account has no Outlook mailbox to send from.",
		);
	}
	if (status === 429) {
		return new IntegrationError("provider", "Outlook is busy (rate limit). Try again in a moment.");
	}
	return new IntegrationError(
		"provider",
		error?.message
			? `Outlook said: ${error.message}`
			: `Outlook answered with an error (${status}).`,
	);
}

const meBody = z.object({
	mail: z.string().nullish(),
	userPrincipalName: z.string().nullish(),
});

const recipients = (addresses: string[]) =>
	addresses.map((address) => ({ emailAddress: { address } }));

export const outlookProvider: IntegrationProvider<Config, Secrets> = {
	oauth: {
		label: "Sign in with Microsoft",
		note: "Emails go out from your Outlook or Microsoft 365 mailbox and appear in its Sent folder.",
		client: OAUTH_CLIENTS.microsoft,
		authorizeUrl: `${AUTH}/authorize`,
		tokenUrl: `${AUTH}/token`,
		scopes: [
			"openid",
			"email",
			"offline_access",
			"https://graph.microsoft.com/Mail.Send",
			"https://graph.microsoft.com/User.Read",
		],
		extraParams: { prompt: "select_account" },
		redirect: { host: "localhost", path: "/oauth/callback" },
		tokenField: "accessToken",
		describe: async (body) => {
			const claims = idTokenClaims(body.id_token);
			const email = [claims.email, claims.preferred_username].find(
				(value): value is string => typeof value === "string" && value.length > 0,
			);
			if (!email) {
				throw new IntegrationError("provider", "Microsoft didn't say which account signed in.");
			}
			return { account: email, config: { email } };
		},
	},
	info: {
		id: "outlook",
		name: "Outlook",
		description: "Send from your Outlook or Microsoft 365 mailbox.",
		capabilities: ["deliver"],
		deliveryKind: "email",
		fields: [
			{
				name: "fromName",
				label: "From name",
				kind: "text",
				optional: true,
				help: "Outlook uses your account's name; this is only kept for the app's records.",
			},
		],
		setup: [],
		docsUrl: "https://support.microsoft.com/account-billing/manage-app-permissions",
	},
	configSchema,
	secretsSchema,

	async test({ config, secrets }) {
		const response = await request("Microsoft", `${GRAPH}/me`, {
			headers: { Authorization: `Bearer ${secrets.accessToken}` },
		});
		const body = await readJson(response);
		if (!response.ok) throw graphError(response.status, body);
		const me = meBody.safeParse(body).data;
		return { account: me?.mail || me?.userPrincipalName || config.email };
	},

	async deliver({ secrets }, delivery) {
		const { attachment } = delivery;
		const response = await request("Outlook", `${GRAPH}/me/sendMail`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${secrets.accessToken}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				message: {
					subject: delivery.subject,
					body: { contentType: "Text", content: delivery.body },
					toRecipients: recipients([delivery.to]),
					ccRecipients: recipients(delivery.cc),
					attachments: [
						{
							"@odata.type": "#microsoft.graph.fileAttachment",
							name: attachment.fileName,
							contentType: attachment.contentType,
							contentBytes: Buffer.from(attachment.content).toString("base64"),
						},
					],
				},
				saveToSentItems: true,
			}),
			signal: delivery.signal,
		});
		if (!response.ok) throw graphError(response.status, await readJson(response));
		return { id: null };
	},
};
