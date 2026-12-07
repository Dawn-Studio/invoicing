import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { DomainError } from "@dawnstudio/core";
import type { Repositories } from "@dawnstudio/db";
import {
	createMcpHandler,
	hostHeaderValidationResponse,
	localhostAllowedHostnames,
	localhostAllowedOrigins,
	originValidationResponse,
} from "@modelcontextprotocol/server";
import { app, clipboard, shell } from "electron";
import { z } from "zod";
import type { AppCommand } from "../../shared/api";
import type { McpSetupTarget, McpStatus } from "../../shared/contract";
import { getMcpPreferences, setMcpPreferences } from "../preferences";
import { secureStore } from "../secure-store";
import type { WorkspaceManager } from "../workspaces";
import { createMcpServer } from "./server";

/**
 * Lets Claude (Claude Code, Claude Desktop) and other MCP apps on this computer use
 * Invoicing's tools while the app runs: a Streamable HTTP endpoint on 127.0.0.1, off until the
 * user turns it on. Every request needs the bearer token kept in the keychain; the Host and
 * Origin checks stop web pages from reaching it through DNS rebinding. The token never goes
 * to the renderer: the settings copy setup snippets to the clipboard from here.
 */

/** The installed app and development builds each get a port, so both can run at once. */
const DEFAULT_PORT = app.isPackaged ? 47_823 : 47_824;
const SERVER_NAME = app.isPackaged ? "invoicing" : "invoicing-dev";
/** mcp-remote bridges Claude Desktop (stdio only) to the HTTP endpoint. Pinned, not "latest". */
const MCP_REMOTE = "mcp-remote@0.16.7";
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const tokenStore = secureStore("mcp.bin", z.object({ token: z.string().min(32).optional() }));

/** What the MCP tools need from the rest of the app. */
export interface McpServices {
	savePdf: (repos: Repositories, invoiceId: string) => Promise<{ path: string; fileName: string }>;
	openInApp: (path: string) => void;
}

export class McpConnector {
	private server: Server | null = null;
	private error: string | null = null;
	private lastUsedAt: number | null = null;
	private readonly handler = createMcpHandler(
		() =>
			createMcpServer({
				repos: this.workspaces.repos,
				workspaceName: this.workspaces.active.name,
				savePdf: this.services.savePdf,
				openInApp: this.services.openInApp,
				revealFile: (path) => shell.showItemInFolder(path),
				onChange: (change) => this.notify({ type: "data.changed", source: "mcp", ...change }),
			}),
		{ onerror: (error) => console.error("MCP", error) },
	);

	constructor(
		private readonly workspaces: WorkspaceManager,
		private readonly notify: (command: AppCommand) => void,
		private readonly services: McpServices,
	) {}

	/** Starts the endpoint if the user turned it on. */
	async start() {
		if (getMcpPreferences().enabled) await this.listen();
	}

	async stop() {
		const server = this.server;
		this.server = null;
		if (!server) return;
		server.closeAllConnections();
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}

	status(): McpStatus {
		const { enabled } = getMcpPreferences();
		const port = this.port();
		return {
			enabled,
			running: this.server !== null,
			error: enabled ? this.error : null,
			port,
			defaultPort: DEFAULT_PORT,
			url: this.url(port),
			serverName: SERVER_NAME,
			lastUsedAt: this.lastUsedAt,
		};
	}

	async setEnabled(enabled: boolean) {
		setMcpPreferences({ enabled });
		if (enabled) await this.listen();
		else await this.stop();
		return this.status();
	}

	async setPort(port: number | null) {
		setMcpPreferences({ port: port === DEFAULT_PORT ? null : port });
		if (getMcpPreferences().enabled) {
			await this.stop();
			await this.listen();
		}
		return this.status();
	}

	/** A new token: every app set up with the old one has to be set up again. */
	async resetToken() {
		await tokenStore.load();
		await tokenStore.update({ token: newToken() });
		return this.status();
	}

	/** Puts a ready-to-paste setup (with the token) on the clipboard. */
	async copySetup(target: McpSetupTarget) {
		const token = await this.token();
		const url = this.url(this.port());
		if (target === "claude-code") {
			clipboard.writeText(
				`claude mcp add --transport http --scope user ${SERVER_NAME} ${url} --header "Authorization: Bearer ${token}"`,
			);
		} else if (target === "claude-desktop") {
			const config = {
				mcpServers: {
					[SERVER_NAME]: {
						command: "npx",
						// mcp-remote expands ${INVOICING_AUTH} itself (a space in args breaks on Windows).
						// biome-ignore lint/suspicious/noTemplateCurlyInString: literal for mcp-remote
						args: ["-y", MCP_REMOTE, url, "--header", "Authorization:${INVOICING_AUTH}"],
						env: { INVOICING_AUTH: `Bearer ${token}` },
					},
				},
			};
			clipboard.writeText(JSON.stringify(config, null, 2));
		} else {
			clipboard.writeText(`Bearer ${token}`);
		}
	}

	private port() {
		return getMcpPreferences().port ?? DEFAULT_PORT;
	}

	private url(port: number) {
		return `http://127.0.0.1:${port}/mcp`;
	}

	/** The token, created on first use. */
	private async token(): Promise<string> {
		await tokenStore.load();
		const existing = tokenStore.read().token;
		if (existing) return existing;
		const token = newToken();
		await tokenStore.update({ token });
		return token;
	}

	private async listen() {
		if (this.server) return;
		this.error = null;
		const token = await this.token().catch((error: unknown) => {
			this.error = error instanceof Error ? error.message : String(error);
			return null;
		});
		if (!token) return;
		const port = this.port();
		const server = createServer((req, res) => void this.serve(req, res));
		await new Promise<void>((resolve) => {
			server.once("error", (error: NodeJS.ErrnoException) => {
				this.error =
					error.code === "EADDRINUSE"
						? `Port ${port} is used by another app. Pick another port.`
						: error.message;
				resolve();
			});
			server.listen(port, "127.0.0.1", () => {
				this.server = server;
				resolve();
			});
		});
	}

	private async serve(req: IncomingMessage, res: ServerResponse) {
		try {
			const url = new URL(req.url ?? "/", "http://127.0.0.1");
			if (url.pathname !== "/mcp") return send(res, 404, { error: "Not found" });

			const abort = new AbortController();
			res.on("close", () => abort.abort());
			const hasBody = req.method !== "GET" && req.method !== "HEAD";
			const request = new Request(url, {
				method: req.method,
				headers: headersOf(req),
				body: hasBody ? await readBody(req) : undefined,
				signal: abort.signal,
			});

			const rejected =
				hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
				originValidationResponse(request, localhostAllowedOrigins());
			if (rejected) return await pipe(rejected, res);
			if (!(await this.authorized(request.headers.get("authorization")))) {
				return send(
					res,
					401,
					rpcError(
						"Invalid or missing token. Copy the setup from Invoicing → Settings → Claude & MCP again.",
					),
				);
			}
			if (!this.workspaces.isOpen) {
				return send(res, 503, rpcError("No workspace is open in Invoicing."));
			}
			this.lastUsedAt = Date.now();
			await pipe(await this.handler.fetch(request), res);
		} catch (error) {
			if (error instanceof DomainError && error.code === "VALIDATION") {
				return send(res, 413, rpcError(error.message));
			}
			console.error("MCP request failed", error);
			if (!res.headersSent) send(res, 500, rpcError("Internal error"));
			else res.end();
		}
	}

	private async authorized(header: string | null) {
		const presented = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
		if (!presented) return false;
		const expected = Buffer.from(await this.token());
		const given = Buffer.from(presented);
		return given.length === expected.length && timingSafeEqual(given, expected);
	}
}

const newToken = () => randomBytes(32).toString("base64url");

function headersOf(req: IncomingMessage) {
	const headers = new Headers();
	for (const [name, value] of Object.entries(req.headers)) {
		if (Array.isArray(value)) for (const item of value) headers.append(name, item);
		else if (value !== undefined) headers.set(name, value);
	}
	return headers;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of req as AsyncIterable<Buffer>) {
		size += chunk.length;
		if (size > MAX_BODY_BYTES) throw new DomainError("VALIDATION", "Request too large");
		chunks.push(chunk);
	}
	return Buffer.concat(chunks);
}

/** Writes a web Response (JSON or an SSE stream) to the Node response. */
async function pipe(response: Response, res: ServerResponse) {
	res.writeHead(response.status, Object.fromEntries(response.headers));
	if (!response.body) {
		res.end();
		return;
	}
	const body = Readable.fromWeb(response.body as unknown as NodeReadableStream);
	await new Promise<void>((resolve) => {
		body.on("error", () => res.destroy());
		res.on("close", () => {
			body.destroy();
			resolve();
		});
		body.pipe(res);
	});
}

function send(res: ServerResponse, status: number, body: unknown) {
	res.writeHead(status, { "content-type": "application/json" });
	res.end(JSON.stringify(body));
}

const rpcError = (message: string) => ({
	jsonrpc: "2.0",
	id: null,
	error: { code: -32_000, message },
});
