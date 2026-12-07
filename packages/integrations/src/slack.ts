import { z } from "zod";
import { IntegrationError, readJson, request } from "./errors";
import { OAUTH_CLIENTS } from "./oauth-clients";
import type { Destination, IntegrationProvider, OAuthTokens } from "./types";

/**
 * Slack. "Sign in with Slack" uses the app's public client (PKCE, no secret). Slack doesn't
 * give desktop sign-ins bot scopes, so it's a user token: invoices are posted as the person
 * who signed in, to channels they're in or as a direct message. The token rotates every 12
 * hours, and Slack ends PKCE sign-ins after 30 days without a refresh. A bot token of a
 * Slack app the user made themselves still works as a pasted key. The PDF is uploaded with
 * Slack's external upload flow and shared with the text.
 */

const API = "https://slack.com/api";

export const SLACK_SCOPES = [
	"chat:write",
	"files:write",
	"channels:read",
	"groups:read",
	"im:write",
	"users:read",
] as const;

const configSchema = z.object({});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({
	/** A bot token (xoxb-) pasted by the user, or the signed-in user's token (xoxp-). */
	token: z
		.string()
		.trim()
		.regex(/^(xoxe\.)?xox[bp]-[A-Za-z0-9-]{10,}$/, "Bot tokens start with xoxb-"),
});
type Secrets = z.infer<typeof secretsSchema>;

const baseBody = z.object({
	ok: z.boolean(),
	error: z.string().optional(),
	needed: z.string().optional(),
});

function slackError(error: string | undefined, needed?: string): IntegrationError {
	switch (error) {
		case "invalid_auth":
		case "not_authed":
		case "account_inactive":
		case "token_revoked":
		case "token_expired":
			return new IntegrationError(
				"auth",
				"Slack didn't accept the token. Reinstall the app in Slack and paste the new bot token.",
			);
		case "missing_scope":
			return new IntegrationError(
				"permission",
				`The Slack app is missing the ${needed ?? "needed"} scope. Add it under OAuth & Permissions, reinstall the app, and paste the new token.`,
			);
		case "not_in_channel":
			return new IntegrationError(
				"provider",
				"The app isn't in that channel yet. In Slack, open the channel and type /invite followed by the app's name.",
			);
		case "channel_not_found":
		case "user_not_found":
			return new IntegrationError("provider", "Slack couldn't find that channel or person.");
		case "is_archived":
			return new IntegrationError("provider", "That channel is archived.");
		case "ratelimited":
			return new IntegrationError("provider", "Slack is busy (rate limit). Try again in a moment.");
	}
	return new IntegrationError("provider", `Slack said: ${error ?? "unknown error"}`);
}

/** Calls a Web API method with form-encoded parameters; Slack reports errors in the body. */
async function call<T extends z.ZodType>(
	secrets: Secrets,
	method: string,
	schema: T,
	params: Record<string, string | number> = {},
	signal?: AbortSignal,
): Promise<z.infer<T>> {
	const response = await request("Slack", `${API}/${method}`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${secrets.token}`,
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: new URLSearchParams(
			Object.entries(params).map(([key, value]): [string, string] => [key, String(value)]),
		).toString(),
		signal,
	});
	if (response.status === 429) throw slackError("ratelimited");
	const body = await readJson(response);
	const base = baseBody.safeParse(body);
	if (!base.success) throw new IntegrationError("provider", "Slack sent an unexpected answer.");
	if (!base.data.ok) throw slackError(base.data.error, base.data.needed);
	const parsed = schema.safeParse(body);
	if (!parsed.success) throw new IntegrationError("provider", "Slack sent an unexpected answer.");
	return parsed.data;
}

const authBody = z.object({ team: z.string(), user: z.string() });

/** User-token sign-ins answer in `authed_user`; refreshes answer at the top level. */
const tokenBody = z.object({
	access_token: z.string().min(1),
	refresh_token: z.string().optional(),
	expires_in: z.number().optional(),
});
function readSlackTokens(body: Record<string, unknown>): OAuthTokens {
	const user = tokenBody.safeParse(body.authed_user);
	const source = user.success ? user : tokenBody.safeParse(body);
	if (!source.success) {
		throw new IntegrationError("provider", "Slack's sign-in answer had no token. Try again.");
	}
	return {
		accessToken: source.data.access_token,
		refreshToken: source.data.refresh_token ?? null,
		expiresIn: source.data.expires_in ?? null,
	};
}

const describe = async (token: string) => {
	const auth = await call({ token }, "auth.test", authBody);
	return `${auth.team} (as @${auth.user})`;
};
const channelsBody = z.object({
	channels: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			is_member: z.boolean().optional(),
			is_archived: z.boolean().optional(),
		}),
	),
	response_metadata: z.object({ next_cursor: z.string().optional() }).optional(),
});
const usersBody = z.object({
	members: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			real_name: z.string().optional(),
			deleted: z.boolean().optional(),
			is_bot: z.boolean().optional(),
			profile: z.object({ real_name: z.string().optional() }).optional(),
		}),
	),
	response_metadata: z.object({ next_cursor: z.string().optional() }).optional(),
});
const openBody = z.object({ channel: z.object({ id: z.string() }) });
const uploadUrlBody = z.object({ upload_url: z.string(), file_id: z.string() });

/** Up to `pages` pages of a cursor-paginated list. */
async function paginate<T>(
	fetchPage: (cursor: string | undefined) => Promise<{ items: T[]; next?: string }>,
	pages = 5,
): Promise<T[]> {
	const all: T[] = [];
	let cursor: string | undefined;
	for (let page = 0; page < pages; page++) {
		const { items, next } = await fetchPage(cursor);
		all.push(...items);
		if (!next) break;
		cursor = next;
	}
	return all;
}

/** A user id (U…/W…) becomes their direct-message channel; channel ids pass through. */
async function resolveChannel(secrets: Secrets, to: string, signal?: AbortSignal) {
	if (!/^[UW][A-Z0-9]+$/.test(to)) return to;
	const opened = await call(secrets, "conversations.open", openBody, { users: to }, signal);
	return opened.channel.id;
}

/** Missing optional scopes just mean fewer choices. */
const unlessMissingScope = <T>(promise: Promise<T[]>): Promise<T[]> =>
	promise.catch((error) => {
		if (error instanceof IntegrationError && error.kind === "permission") return [];
		throw error;
	});

export const slackProvider: IntegrationProvider<Config, Secrets> = {
	oauth: {
		label: "Sign in with Slack",
		note: "Invoices are posted as you, in channels you're in or as a direct message.",
		client: OAUTH_CLIENTS.slack,
		authorizeUrl: "https://slack.com/oauth/v2/authorize",
		tokenUrl: `${API}/oauth.v2.access`,
		scopes: [...SLACK_SCOPES],
		// Desktop sign-ins may only ask for user scopes.
		scopeParam: "user_scope",
		// Slack matches the registered redirect exactly, port included.
		redirect: { host: "localhost", path: "/slack/callback", port: 53682 },
		tokenField: "token",
		readTokens: readSlackTokens,
		describe: async (_body, accessToken) => ({ account: await describe(accessToken) }),
		revoke: async ({ accessToken }) => {
			await call({ token: accessToken }, "auth.revoke", baseBody).catch(() => {});
		},
	},
	info: {
		id: "slack",
		name: "Slack",
		description: "Post the invoice PDF with a message to a channel or a person.",
		capabilities: ["deliver"],
		deliveryKind: "chat",
		fields: [
			{
				name: "token",
				label: "Bot token",
				kind: "password",
				secret: true,
				placeholder: "xoxb-…",
			},
		],
		setup: [
			"Go to api.slack.com/apps → Create New App → From scratch, and pick your workspace.",
			`Under OAuth & Permissions, add the bot scopes ${SLACK_SCOPES.join(", ")}.`,
			"Install the app to your workspace and copy the Bot User OAuth Token.",
			"Invite the app to the channels it should post in (/invite in the channel).",
		],
		docsUrl: "https://api.slack.com/authentication/basics",
	},
	configSchema,
	secretsSchema,

	async test({ secrets }) {
		return { account: await describe(secrets.token) };
	},

	async destinations({ secrets }) {
		const [channels, people] = await Promise.all([
			unlessMissingScope(
				paginate(async (cursor) => {
					const page = await call(secrets, "conversations.list", channelsBody, {
						types: "public_channel,private_channel",
						exclude_archived: "true",
						limit: 200,
						...(cursor ? { cursor } : {}),
					});
					return { items: page.channels, next: page.response_metadata?.next_cursor };
				}),
			),
			unlessMissingScope(
				paginate(async (cursor) => {
					const page = await call(secrets, "users.list", usersBody, {
						limit: 200,
						...(cursor ? { cursor } : {}),
					});
					return { items: page.members, next: page.response_metadata?.next_cursor };
				}),
			),
		]);
		const destinations: Destination[] = [
			...channels
				.filter((channel) => channel.is_member && !channel.is_archived)
				.map((channel) => ({ id: channel.id, name: `#${channel.name}`, kind: "channel" as const })),
			...people
				.filter((person) => !person.deleted && !person.is_bot && person.id !== "USLACKBOT")
				.map((person) => ({
					id: person.id,
					name: person.profile?.real_name || person.real_name || person.name,
					kind: "person" as const,
				})),
		];
		return destinations.sort(
			(a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name),
		);
	},

	async deliver({ secrets }, delivery) {
		const { signal, attachment } = delivery;
		const channel = await resolveChannel(secrets, delivery.to, signal);
		const upload = await call(
			secrets,
			"files.getUploadURLExternal",
			uploadUrlBody,
			{ filename: attachment.fileName, length: attachment.content.byteLength },
			signal,
		);
		const uploaded = await request("Slack", upload.upload_url, {
			method: "POST",
			headers: { "Content-Type": "application/octet-stream" },
			body: Buffer.from(attachment.content),
			signal,
		});
		if (!uploaded.ok) {
			throw new IntegrationError("provider", `Slack didn't take the PDF (${uploaded.status}).`);
		}
		await call(
			secrets,
			"files.completeUploadExternal",
			baseBody,
			{
				files: JSON.stringify([{ id: upload.file_id, title: delivery.subject }]),
				channel_id: channel,
				initial_comment: delivery.body,
			},
			signal,
		);
		return { id: upload.file_id };
	},
};
