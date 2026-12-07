import { dirname } from "node:path";
import { invoiceCardHtml } from "virtual:mcp-apps";
import {
	DomainError,
	formatMoney,
	formatQuantity,
	issueProblems,
	lineAmount,
	todayIso,
} from "@dawnstudio/core";
import type { Repositories } from "@dawnstudio/db";
import {
	RESOURCE_MIME_TYPE,
	registerAppResource,
	registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { type CallToolResult, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { CARD_TOOLS, type InvoiceCard } from "../../shared/invoice-card";
import { type AssistantTools, createTools, type ToolChange, WRITE_TOOLS } from "../assistant/tools";

/**
 * The MCP server: the in-app assistant's tools, offered to Claude (or any MCP client) as they
 * are, with the same repositories and rules. Tools about one invoice also come with an
 * interactive card (an MCP App) that hosts like Claude show in the chat, where the user can
 * issue, download, send or open the invoice. Sending, payments and deleting stay in the app.
 */

type ToolName = keyof AssistantTools;

const CARD_URI = "ui://invoicing/invoice-card.html";

/** Shown by MCP clients next to each tool. */
const TITLES: Record<ToolName, string> = {
	getBusinessProfile: "Get business profile",
	searchClients: "Search clients",
	getClient: "Get client",
	searchInvoices: "Search invoices",
	getInvoice: "Get invoice",
	searchCatalog: "Search saved items",
	listTaxRates: "List tax rates",
	getReport: "Get report",
	createClient: "Create client",
	createDraftInvoice: "Create draft invoice",
	updateDraftInvoice: "Update draft invoice",
	issueInvoice: "Issue invoice",
	saveInvoicePdf: "Save invoice PDF",
	addCatalogItem: "Save item",
};

/** Tools whose result is about one invoice: they show the card. */
const CARD_RESULTS: ToolName[] = [
	"createDraftInvoice",
	"updateDraftInvoice",
	"issueInvoice",
	"saveInvoicePdf",
];

const isWrite = (name: string) => (WRITE_TOOLS as readonly string[]).includes(name);

export interface McpServerContext {
	repos: Repositories;
	workspaceName: string;
	/** Renders an issued invoice and saves it to the export folder. */
	savePdf: (repos: Repositories, invoiceId: string) => Promise<{ path: string; fileName: string }>;
	/** Shows a saved file in Finder / Explorer. */
	revealFile: (path: string) => void;
	/** Brings the app to the front at a screen, e.g. "/invoices/…". */
	openInApp: (path: string) => void;
	onChange: (change: ToolChange) => void;
}

export function createMcpServer(context: McpServerContext) {
	const { repos, workspaceName, onChange } = context;
	const server = new McpServer(
		{ name: "invoicing", title: "Invoicing", version: "1.0.0" },
		{ instructions: instructions(repos, workspaceName) },
	);
	const tools = createTools(() => repos, { savePdf: context.savePdf, onChange });
	const card = (invoiceId: string, pdf?: { path: string; fileName: string }) =>
		invoiceCard(repos, workspaceName, invoiceId, pdf);

	for (const name of Object.keys(tools) as ToolName[]) {
		const tool = tools[name] as unknown as {
			description: string;
			inputSchema: z.ZodObject;
			execute: (input: unknown, options: unknown) => unknown;
		};
		const writes = isWrite(name) || name === "saveInvoicePdf";
		const hasCard = CARD_RESULTS.includes(name);
		const config = {
			title: TITLES[name],
			description: tool.description,
			inputSchema: tool.inputSchema,
			annotations: {
				title: TITLES[name],
				readOnlyHint: !writes,
				// Adds, edits or issues; nothing is removed or sent.
				destructiveHint: false,
				idempotentHint: !writes || name === "updateDraftInvoice",
				openWorldHint: false,
			},
		};
		const handler = async (input: unknown): Promise<CallToolResult> =>
			safely(async () => {
				const output = (await tool.execute(input, { toolCallId: "mcp", messages: [] })) as
					| (Record<string, unknown> & { invoiceId?: string; path?: string; fileName?: string })
					| null;
				const result: CallToolResult = {
					content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
				};
				if (hasCard && output?.invoiceId) {
					const pdf =
						output.path && output.fileName
							? { path: output.path, fileName: output.fileName }
							: undefined;
					result.structuredContent = { invoice: card(output.invoiceId, pdf) };
				}
				return result;
			});
		if (hasCard) {
			registerAppTool(
				server,
				name,
				{ ...config, _meta: { ui: { resourceUri: CARD_URI } } },
				handler,
			);
		} else {
			server.registerTool(name, config, handler);
		}
	}

	registerAppTool(
		server,
		"showInvoice",
		{
			title: "Show invoice",
			description:
				"Show one invoice to the user as an interactive card, with buttons to issue it (drafts), download the PDF, send it or open it in Invoicing. Use after finding an invoice the user wants to see or act on.",
			inputSchema: z.object({ id: z.string().min(1).max(64).describe("Invoice id") }),
			annotations: { title: "Show invoice", readOnlyHint: true, openWorldHint: false },
			_meta: { ui: { resourceUri: CARD_URI } },
		},
		async ({ id }) =>
			safely(() => {
				const invoice = card(id);
				return {
					content: [{ type: "text", text: summary(invoice) }],
					structuredContent: { invoice },
				};
			}),
	);

	// Only the card calls these (the model has saveInvoicePdf and can't move the user's window).
	registerAppTool(
		server,
		CARD_TOOLS.open,
		{
			title: "Open in Invoicing",
			description:
				"Brings Invoicing to the front with the invoice open (optionally its send dialog).",
			inputSchema: z.object({
				id: z.string().min(1).max(64),
				action: z.enum(["send"]).optional(),
			}),
			annotations: { readOnlyHint: true, openWorldHint: false },
			_meta: { ui: { resourceUri: CARD_URI, visibility: ["app"] } },
		},
		async ({ id, action }) =>
			safely(() => {
				const invoice = card(id);
				context.openInApp(`/invoices/${id}${action ? `?action=${action}` : ""}`);
				return {
					content: [{ type: "text", text: `Opened ${invoice.number ?? "the draft"} in Invoicing` }],
					structuredContent: { invoice },
				};
			}),
	);

	registerAppTool(
		server,
		CARD_TOOLS.download,
		{
			title: "Download PDF",
			description: "Saves the invoice PDF to the export folder and shows it in Finder.",
			inputSchema: z.object({ id: z.string().min(1).max(64) }),
			annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
			_meta: { ui: { resourceUri: CARD_URI, visibility: ["app"] } },
		},
		async ({ id }) =>
			safely(async () => {
				const saved = await context.savePdf(repos, id);
				context.revealFile(saved.path);
				onChange({
					tool: CARD_TOOLS.download,
					invoiceId: id,
					to: `/invoices/${id}`,
					message: `Saved ${saved.fileName}`,
				});
				return {
					content: [{ type: "text", text: `Saved ${saved.path}` }],
					structuredContent: { invoice: card(id, saved) },
				};
			}),
	);

	registerAppResource(
		server,
		"Invoice card",
		CARD_URI,
		{
			description: "An invoice with its status, lines and totals, and buttons to act on it.",
			_meta: { ui: { prefersBorder: false } },
		},
		async () => ({
			contents: [
				{
					uri: CARD_URI,
					mimeType: RESOURCE_MIME_TYPE,
					text: invoiceCardHtml,
					_meta: { ui: { prefersBorder: false } },
				},
			],
		}),
	);

	return server;
}

/** Runs a tool body; errors become tool errors the model (or the card) can show. */
async function safely(
	body: () => CallToolResult | Promise<CallToolResult>,
): Promise<CallToolResult> {
	try {
		return await body();
	} catch (error) {
		return { isError: true, content: [{ type: "text", text: describe(error) }] };
	}
}

/** Errors the model can act on; anything unexpected is logged and stays vague. */
function describe(error: unknown): string {
	if (error instanceof DomainError) return error.message;
	if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Invalid input";
	console.error("MCP tool failed", error);
	return "Something went wrong in Invoicing. Try again, or do this in the app.";
}

/** What the card shows, formatted by the app. */
export function invoiceCard(
	repos: Repositories,
	workspace: string,
	invoiceId: string,
	pdf?: { path: string; fileName: string },
): InvoiceCard {
	const invoice = repos.invoices.get(invoiceId);
	const code = invoice.currency;
	const money = (value: number) => formatMoney(value, code, "en");
	let client = invoice.snapshot?.client.name ?? null;
	if (!client && invoice.clientId) {
		try {
			client = repos.clients.get(invoice.clientId).name;
		} catch {
			client = null;
		}
	}
	const balance = invoice.total - invoice.amountPaid;
	return {
		id: invoice.id,
		number: invoice.number,
		status: invoice.status,
		overdue: invoice.status === "issued" && balance > 0 && invoice.dueDate < todayIso(),
		client,
		workspace,
		currency: code,
		issueDate: invoice.issueDate,
		dueDate: invoice.dueDate,
		items: invoice.items.map((item) => ({
			description: item.description,
			quantity: `${formatQuantity(item.quantity)}${item.unit ? ` ${item.unit}` : ""}`,
			unitPrice: money(item.unitPrice),
			amount: money(lineAmount(item)),
		})),
		discount: invoice.discountTotal > 0 ? `−${money(invoice.discountTotal)}` : null,
		tax: invoice.taxTotal !== 0 ? money(invoice.taxTotal) : null,
		total: money(invoice.total),
		paid: invoice.amountPaid !== 0 ? money(invoice.amountPaid) : null,
		balance: money(balance),
		problems:
			invoice.status === "draft"
				? issueProblems({
						client: client ? { name: client } : null,
						items: invoice.items,
						issueDate: invoice.issueDate,
						dueDate: invoice.dueDate,
						discount: invoice.discount,
					} as Parameters<typeof issueProblems>[0])
				: [],
		pdf: pdf ? { fileName: pdf.fileName, folder: dirname(pdf.path) } : null,
	};
}

/** The card in one line, for the model. */
function summary(card: InvoiceCard) {
	const what = card.number ?? "Draft invoice";
	return `${what} (${card.overdue ? "overdue" : card.status}) for ${card.client ?? "no client"}: ${card.total}, due ${card.dueDate}. Shown to the user as a card.`;
}

/** Sent once per connection: the same ground rules the in-app assistant gets. */
function instructions(repos: Repositories, workspaceName: string): string {
	const profile = repos.profile.get();
	return [
		`Invoicing is a desktop invoicing app. These tools work on the workspace "${workspaceName}"${profile ? ` (business: ${profile.name})` : ""}, the one open in the app.`,
		`Today is ${todayIso()}. The default currency is ${profile?.defaultCurrency ?? "USD"} and payment terms are ${profile?.paymentTermsDays ?? 14} days.`,
		"- Look things up instead of guessing. Never invent ids, clients, prices or tax rates.",
		"- Search for a client before creating one. List the tax rates before adding tax to a line.",
		'- Amounts and quantities are decimal strings in the invoice currency ("1250.50", "1.5").',
		"- You can create clients, draft invoices and saved items, change drafts, issue drafts and save PDFs of issued invoices.",
		"- Issue only when the user asked to: issuing assigns the invoice number and locks it for good.",
		"- Invoice results come with an interactive card where the user can issue, download the PDF, send or open the invoice in the app; use showInvoice to show an existing invoice that way. Don't repeat the card's details in text.",
		"- Sending, recording payments, voiding and deleting happen in the app: point the user to the card's buttons or the app.",
		"- If something essential is missing (who to bill, what for, or a price), ask the user.",
	].join("\n");
}
