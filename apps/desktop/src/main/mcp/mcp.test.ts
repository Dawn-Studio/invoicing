import { mkdtempSync, rmSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DomainError } from "@dawnstudio/core";
import {
	createRepositories,
	type OpenedDatabase,
	openDatabase,
	type Repositories,
} from "@dawnstudio/db";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppCommand } from "../../shared/api";
import type { InvoiceCard } from "../../shared/invoice-card";
import type { WorkspaceManager } from "../workspaces";
import { McpConnector } from ".";

const userData = mkdtempSync(join(tmpdir(), "invoicing-mcp-"));
const clipboard = vi.hoisted(() => ({ text: "" }));
const revealed = vi.hoisted((): string[] => []);

vi.mock("electron", () => ({
	app: { getPath: () => userData, isPackaged: false },
	shell: { showItemInFolder: (path: string) => revealed.push(path) },
	clipboard: {
		writeText: (text: string) => {
			clipboard.text = text;
		},
	},
	// A keychain stand-in that keeps the text as it is.
	safeStorage: {
		isAsyncEncryptionAvailable: async () => true,
		encryptStringAsync: async (text: string) => Buffer.from(text),
		decryptStringAsync: async (bytes: Buffer) => ({
			result: bytes.toString(),
			shouldReEncrypt: false,
		}),
	},
}));

const migrationsFolder = fileURLToPath(
	new URL("../../../../../packages/db/migrations", import.meta.url),
);

let database: OpenedDatabase;
let repos: Repositories;
let connector: McpConnector;
let commands: AppCommand[];
let opened: string[];
let url: string;
let token: string;

beforeEach(async () => {
	database = openDatabase({ file: ":memory:", migrationsFolder });
	repos = createRepositories(database.db, { today: () => "2026-12-04" });
	repos.profile.save({ name: "Dawn Studio", defaultCurrency: "EUR", paymentTermsDays: 14 });
	commands = [];
	opened = [];
	revealed.length = 0;
	const workspaces = { repos, isOpen: true, active: { name: "Studio" } };
	connector = new McpConnector(
		workspaces as unknown as WorkspaceManager,
		(command) => commands.push(command),
		{
			// Rendering needs a real window; a stand-in records the export like the real one.
			savePdf: async (r, id) => {
				const invoice = r.invoices.get(id);
				if (!invoice.number) throw new DomainError("INVALID_STATE", "Issue the invoice first");
				const fileName = `${invoice.number}.pdf`;
				r.invoices.recordExport(id, fileName);
				return { path: join(userData, fileName), fileName };
			},
			openInApp: (path) => opened.push(path),
		},
	);
	await connector.setPort(40_000 + Math.floor(Math.random() * 20_000));
	const status = await connector.setEnabled(true);
	expect(status.running).toBe(true);
	url = status.url;
	await connector.copySetup("token");
	token = clipboard.text.replace("Bearer ", "");
});

afterEach(async () => {
	await connector.setEnabled(false);
	database.close();
});

afterAll(() => rmSync(userData, { recursive: true, force: true }));

async function connect(bearer = token) {
	const client = new Client({ name: "test", version: "1.0.0" });
	await client.connect(
		new StreamableHTTPClientTransport(new URL(url), {
			requestInit: { headers: { Authorization: `Bearer ${bearer}` } },
		}),
	);
	return client;
}

const text = (result: unknown) =>
	(result as { content: { type: string; text: string }[] }).content[0]?.text ?? "";

describe("MCP endpoint", () => {
	it("lists the assistant's tools, marking which ones change data", async () => {
		const client = await connect();
		const { tools } = await client.listTools();
		const byName = new Map(tools.map((tool) => [tool.name, tool]));
		expect(byName.get("createDraftInvoice")?.annotations?.readOnlyHint).toBe(false);
		expect(byName.get("searchClients")?.annotations?.readOnlyHint).toBe(true);
		expect(byName.get("issueInvoice")?.annotations?.readOnlyHint).toBe(false);
		expect(byName.has("deleteDraft")).toBe(false);
		expect(client.getInstructions()).toContain('workspace "Studio"');
		await client.close();
	});

	it("creates a draft invoice and tells the open window", async () => {
		const acme = repos.clients.create({ name: "Acme", currency: "USD", paymentTermsDays: 30 });
		const client = await connect();
		const result = await client.callTool({
			name: "createDraftInvoice",
			arguments: {
				clientId: acme.id,
				items: [{ description: "Design", quantity: "10", unit: "h", unitPrice: "120" }],
			},
		});
		const { invoiceId, total } = JSON.parse(text(result));
		expect(total).toBe("$1,200.00");
		const invoice = repos.invoices.get(invoiceId);
		expect(invoice).toMatchObject({ status: "draft", currency: "USD", dueDate: "2027-01-03" });
		expect(commands).toEqual([
			{
				type: "data.changed",
				source: "mcp",
				tool: "createDraftInvoice",
				invoiceId,
				message: "Created a draft invoice for Acme",
				to: `/invoices/${invoiceId}`,
			},
		]);
		await client.close();
	});

	it("shows invoice results as a card (MCP App) and hides the card's own tools from the model", async () => {
		const client = await connect();
		const { tools } = await client.listTools();
		const meta = (name: string) =>
			tools.find((tool) => tool.name === name)?._meta as
				| { ui?: { resourceUri?: string; visibility?: string[] } }
				| undefined;
		expect(meta("createDraftInvoice")?.ui?.resourceUri).toBe("ui://invoicing/invoice-card.html");
		expect(meta("showInvoice")?.ui?.resourceUri).toBe("ui://invoicing/invoice-card.html");
		expect(meta("openInvoiceInApp")?.ui?.visibility).toEqual(["app"]);
		expect(meta("searchClients")?.ui).toBeUndefined();

		const resource = await client.readResource({ uri: "ui://invoicing/invoice-card.html" });
		const [content] = resource.contents;
		expect(content?.mimeType).toBe("text/html;profile=mcp-app");
		const html = content && "text" in content ? content.text : "";
		expect(html).toMatch(/^<!doctype html>/);
		expect(html).toContain('<div id="root">');
		// Self-contained: the host's sandbox can't load other files.
		expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=/);
		await client.close();
	});

	it("issues, saves the PDF and opens the invoice, returning the card each time", async () => {
		const acme = repos.clients.create({ name: "Acme", currency: "EUR" });
		const client = await connect();
		const created = await client.callTool({
			name: "createDraftInvoice",
			arguments: {
				clientId: acme.id,
				items: [{ description: "Design", quantity: "2", unit: "day", unitPrice: "800" }],
			},
		});
		const draft = (created.structuredContent as { invoice: InvoiceCard }).invoice;
		expect(draft).toMatchObject({
			status: "draft",
			number: null,
			client: "Acme",
			total: "€1,600.00",
			problems: [],
			items: [
				{ description: "Design", quantity: "2 day", unitPrice: "€800.00", amount: "€1,600.00" },
			],
		});

		const issued = await client.callTool({ name: "issueInvoice", arguments: { id: draft.id } });
		const card = (issued.structuredContent as { invoice: InvoiceCard }).invoice;
		expect(card.status).toBe("issued");
		expect(card.number).toBeTruthy();
		expect(repos.invoices.get(draft.id).status).toBe("issued");

		const pdf = await client.callTool({ name: "downloadInvoicePdf", arguments: { id: draft.id } });
		expect((pdf.structuredContent as { invoice: InvoiceCard }).invoice.pdf).toEqual({
			fileName: `${card.number}.pdf`,
			folder: userData,
		});
		expect(revealed).toEqual([join(userData, `${card.number}.pdf`)]);

		await client.callTool({
			name: "openInvoiceInApp",
			arguments: { id: draft.id, action: "send" },
		});
		expect(opened).toEqual([`/invoices/${draft.id}?action=send`]);

		// Every change told the open window, so it refetches as it happens.
		expect(commands.map((command) => command.type === "data.changed" && command.tool)).toEqual([
			"createDraftInvoice",
			"issueInvoice",
			"downloadInvoicePdf",
		]);
		await client.close();
	});

	it("explains why a draft can't be issued yet", async () => {
		const client = await connect();
		const created = await client.callTool({
			name: "createDraftInvoice",
			arguments: { items: [{ description: "Design", quantity: "1", unitPrice: "100" }] },
		});
		const draft = (created.structuredContent as { invoice: InvoiceCard }).invoice;
		expect(draft.problems).toEqual(["Choose a client"]);
		const issued = await client.callTool({ name: "issueInvoice", arguments: { id: draft.id } });
		expect(issued.isError).toBe(true);
		expect(text(issued)).toBe("Choose a client");
		await client.close();
	});

	it("returns domain errors as tool errors", async () => {
		const client = await connect();
		const result = await client.callTool({ name: "getInvoice", arguments: { id: "missing" } });
		expect(result.isError).toBe(true);
		expect(commands).toEqual([]);
		await client.close();
	});

	it("serves 2025-era clients (mcp-remote, older Claude apps) statelessly", async () => {
		const post = async (body: unknown) => {
			const response = await fetch(url, {
				method: "POST",
				headers: {
					authorization: `Bearer ${token}`,
					"content-type": "application/json",
					accept: "application/json, text/event-stream",
					"mcp-protocol-version": "2025-06-18",
				},
				body: JSON.stringify(body),
			});
			const raw = await response.text();
			const data = raw.includes("data:") ? raw.split("data:")[1] : raw;
			return JSON.parse(data ?? "") as { result?: Record<string, unknown> };
		};
		const init = await post({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "mcp-remote", version: "0.16.7" },
			},
		});
		expect(init.result?.protocolVersion).toBe("2025-06-18");
		const list = await post({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
		expect(list.result?.tools).toHaveLength(17);
	});

	it("refuses requests without the right token", async () => {
		await expect(connect("wrong")).rejects.toThrow();
		const response = await fetch(url, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: "{}",
		});
		expect(response.status).toBe(401);
	});

	it("refuses other Host names (DNS rebinding)", async () => {
		const status = await new Promise<number>((resolve, reject) => {
			const req = httpRequest(
				url,
				{
					method: "POST",
					headers: {
						host: "evil.example",
						authorization: `Bearer ${token}`,
						"content-type": "application/json",
					},
				},
				(res) => {
					res.resume();
					resolve(res.statusCode ?? 0);
				},
			);
			req.on("error", reject);
			req.end("{}");
		});
		expect(status).toBe(403);
	});

	it("copies a Claude Code command with the token", async () => {
		await connector.copySetup("claude-code");
		expect(clipboard.text).toBe(
			`claude mcp add --transport http --scope user invoicing-dev ${url} --header "Authorization: Bearer ${token}"`,
		);
	});
});
