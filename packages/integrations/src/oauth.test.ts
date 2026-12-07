import { afterEach, describe, expect, it, vi } from "vitest";
import { IntegrationError } from "./errors";
import { gmailProvider } from "./gmail";
import { authorizeUrl, exchangeCode, idTokenClaims, refreshTokens } from "./oauth";
import { outlookProvider } from "./outlook";
import { slackProvider } from "./slack";
import type { DeliveryContext, OAuthSpec } from "./types";

const spec: OAuthSpec = {
	label: "Sign in with Test",
	client: { clientId: "client-1" },
	authorizeUrl: "https://auth.example.com/authorize",
	tokenUrl: "https://auth.example.com/token",
	scopes: ["a", "b"],
	redirect: { host: "127.0.0.1", path: "/oauth/callback" },
	tokenField: "accessToken",
	describe: async () => ({ account: "me" }),
};

/** Records fetch calls and answers each with the next queued response. */
function stubFetch(...answers: [status: number, body: unknown][]) {
	const calls: { url: string; init: RequestInit }[] = [];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit = {}) => {
			calls.push({ url, init });
			const [status, body] = answers.shift() ?? [500, {}];
			return new Response(body === null ? null : JSON.stringify(body), { status });
		}),
	);
	return calls;
}

afterEach(() => vi.unstubAllGlobals());

const idToken = (claims: Record<string, unknown>) =>
	`x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;

const expectError = async (promise: Promise<unknown>, kind: string, text?: RegExp) => {
	const error = await promise.then(
		() => null,
		(failure: unknown) => failure,
	);
	expect(error).toBeInstanceOf(IntegrationError);
	expect((error as IntegrationError).kind).toBe(kind);
	if (text) expect((error as IntegrationError).message).toMatch(text);
};

describe("browser sign-in", () => {
	it("builds a PKCE authorize URL", () => {
		const url = new URL(
			authorizeUrl(
				{ ...spec, extraParams: { access_type: "offline" } },
				{ redirectUri: "http://127.0.0.1:5000/oauth/callback", state: "s1", challenge: "c1" },
			),
		);
		expect(Object.fromEntries(url.searchParams)).toEqual({
			client_id: "client-1",
			response_type: "code",
			redirect_uri: "http://127.0.0.1:5000/oauth/callback",
			scope: "a b",
			state: "s1",
			code_challenge: "c1",
			code_challenge_method: "S256",
			access_type: "offline",
		});
	});

	it("asks Slack for user scopes, comma-separated", () => {
		const oauth = slackProvider.oauth as OAuthSpec;
		const url = new URL(
			authorizeUrl(
				{ ...oauth, client: { clientId: "1.2" } },
				{ redirectUri: "http://localhost:53682/slack/callback", state: "s", challenge: "c" },
			),
		);
		expect(url.searchParams.get("user_scope")).toBe(
			"chat:write,files:write,channels:read,groups:read,im:write,users:read",
		);
		expect(url.searchParams.has("scope")).toBe(false);
	});

	it("exchanges the code with the verifier, and the secret only when there is one", async () => {
		const calls = stubFetch(
			[200, { access_token: "at", refresh_token: "rt", expires_in: 900 }],
			[200, { access_token: "at2" }],
		);
		const { tokens } = await exchangeCode(spec, "Test", {
			code: "code-1",
			redirectUri: "http://127.0.0.1:5000/oauth/callback",
			verifier: "v1",
		});
		expect(tokens).toEqual({ accessToken: "at", refreshToken: "rt", expiresIn: 900 });
		expect(Object.fromEntries(new URLSearchParams(String(calls[0]?.init.body)))).toEqual({
			grant_type: "authorization_code",
			code: "code-1",
			redirect_uri: "http://127.0.0.1:5000/oauth/callback",
			code_verifier: "v1",
			client_id: "client-1",
		});

		await exchangeCode(
			{ ...spec, client: { clientId: "client-1", clientSecret: "not-secret" } },
			"Test",
			{ code: "c", redirectUri: "r", verifier: "v" },
		);
		expect(new URLSearchParams(String(calls[1]?.init.body)).get("client_secret")).toBe(
			"not-secret",
		);
	});

	it("refreshes, and turns a dead refresh token into 'sign in again'", async () => {
		const calls = stubFetch(
			[200, { access_token: "new", refresh_token: "rt2", expires_in: 900 }],
			[400, { error: "invalid_grant" }],
		);
		await expect(refreshTokens(spec, "Test", "rt1")).resolves.toMatchObject({
			tokens: { accessToken: "new", refreshToken: "rt2" },
		});
		expect(new URLSearchParams(String(calls[0]?.init.body)).get("grant_type")).toBe(
			"refresh_token",
		);
		await expectError(refreshTokens(spec, "Test", "rt2"), "auth", /Sign in again/);
	});

	it("reads Slack's user token and its errors in a 200 answer", async () => {
		const oauth = { ...(slackProvider.oauth as OAuthSpec), client: { clientId: "1.2" } };
		stubFetch(
			[
				200,
				{
					ok: true,
					team: { name: "Dawn" },
					authed_user: {
						access_token: "xoxe.xoxp-1-abc",
						refresh_token: "xoxe-1-r",
						expires_in: 43_200,
					},
				},
			],
			[200, { ok: false, error: "invalid_refresh_token" }],
		);
		await expect(
			exchangeCode(oauth, "Slack", { code: "c", redirectUri: "r", verifier: "v" }),
		).resolves.toMatchObject({
			tokens: { accessToken: "xoxe.xoxp-1-abc", refreshToken: "xoxe-1-r", expiresIn: 43_200 },
		});
		await expectError(refreshTokens(oauth, "Slack", "xoxe-1-r"), "auth");
	});

	it("reads ID token claims and refuses a missing client", () => {
		expect(idTokenClaims(idToken({ email: "a@b.c" }))).toEqual({ email: "a@b.c" });
		expect(idTokenClaims("garbage")).toEqual({});
		expect(() =>
			authorizeUrl({ ...spec, client: null }, { redirectUri: "r", state: "s", challenge: "c" }),
		).toThrow(IntegrationError);
	});
});

const delivery: DeliveryContext = {
	to: "ingrid@halden.se",
	cc: ["ap@halden.se"],
	subject: "Invoice INV-0042",
	body: "Hi Ingrid",
	attachment: {
		fileName: "INV-0042.pdf",
		contentType: "application/pdf",
		content: new TextEncoder().encode("%PDF-1.7"),
	},
	senderName: "Dawn Studio",
};

describe("gmail", () => {
	const connection = {
		config: { email: "me@studio.com", fromName: "" },
		secrets: { accessToken: "ya29.token" },
	};

	it("takes the account from the ID token", async () => {
		await expect(
			gmailProvider.oauth?.describe({ id_token: idToken({ email: "me@studio.com" }) }, "at"),
		).resolves.toEqual({ account: "me@studio.com", config: { email: "me@studio.com" } });
	});

	it("sends a MIME message with the PDF from the signed-in address", async () => {
		const calls = stubFetch([200, { id: "msg-1" }]);
		await expect(gmailProvider.deliver?.(connection, delivery)).resolves.toEqual({ id: "msg-1" });
		expect(calls[0]?.url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
		const raw = Buffer.from(
			JSON.parse(String(calls[0]?.init.body)).raw as string,
			"base64url",
		).toString();
		expect(raw).toContain("From: Dawn Studio <me@studio.com>");
		expect(raw).toContain("To: ingrid@halden.se");
		expect(raw).toContain("Cc: ap@halden.se");
		expect(raw).toContain("Content-Disposition: attachment; filename=INV-0042.pdf");
		expect(calls[0]?.init.headers).toMatchObject({ Authorization: "Bearer ya29.token" });
	});

	it("explains a signed-out or refused send", async () => {
		stubFetch([401, { error: { message: "Invalid Credentials" } }]);
		await expectError(gmailProvider.deliver?.(connection, delivery) ?? Promise.resolve(), "auth");
		stubFetch([403, { error: { message: "Insufficient Permission" } }]);
		await expectError(
			gmailProvider.deliver?.(connection, delivery) ?? Promise.resolve(),
			"permission",
			/Insufficient Permission/,
		);
	});
});

describe("outlook", () => {
	const connection = {
		config: { email: "me@studio.com", fromName: "" },
		secrets: { accessToken: "eyJ.token" },
	};

	it("takes the account from the ID token", async () => {
		await expect(
			outlookProvider.oauth?.describe(
				{ id_token: idToken({ preferred_username: "me@studio.com" }) },
				"at",
			),
		).resolves.toEqual({ account: "me@studio.com", config: { email: "me@studio.com" } });
	});

	it("sends through Graph with the PDF attached", async () => {
		const calls = stubFetch([202, null]);
		await expect(outlookProvider.deliver?.(connection, delivery)).resolves.toEqual({ id: null });
		expect(calls[0]?.url).toBe("https://graph.microsoft.com/v1.0/me/sendMail");
		const body = JSON.parse(String(calls[0]?.init.body));
		expect(body.saveToSentItems).toBe(true);
		expect(body.message.toRecipients).toEqual([{ emailAddress: { address: "ingrid@halden.se" } }]);
		expect(body.message.attachments[0]).toMatchObject({
			"@odata.type": "#microsoft.graph.fileAttachment",
			name: "INV-0042.pdf",
			contentBytes: Buffer.from("%PDF-1.7").toString("base64"),
		});
	});

	it("explains a mailbox that can't send", async () => {
		stubFetch([403, { error: { code: "ErrorAccessDenied", message: "Access is denied" } }]);
		await expectError(
			outlookProvider.deliver?.(connection, delivery) ?? Promise.resolve(),
			"permission",
			/approve the app/,
		);
	});
});
