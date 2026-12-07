/**
 * What the invoice card in Claude (an MCP App) shows: the `structuredContent.invoice` of every
 * tool result that has the card. Amounts come formatted from the app, so the card never does
 * money maths.
 */
export interface InvoiceCard {
	id: string;
	/** Null until issued. */
	number: string | null;
	status: "draft" | "issued" | "paid" | "void";
	/** Issued, unpaid and past the due date. */
	overdue: boolean;
	client: string | null;
	workspace: string;
	currency: string;
	/** ISO dates. */
	issueDate: string;
	dueDate: string;
	items: {
		description: string;
		/** e.g. "10 h" */
		quantity: string;
		unitPrice: string;
		amount: string;
	}[];
	/** Null when there's no discount, e.g. "−€100.00". */
	discount: string | null;
	/** Null when there's no tax. */
	tax: string | null;
	total: string;
	/** Null when nothing has been paid. */
	paid: string | null;
	balance: string;
	/** What stops a draft from being issued (empty when it can be). */
	problems: string[];
	/** The PDF this result saved, if it saved one. */
	pdf: { fileName: string; folder: string } | null;
}

/** Tools the card calls (hidden from the model, except issuing); see `main/mcp/server.ts`. */
export const CARD_TOOLS = {
	open: "openInvoiceInApp",
	download: "downloadInvoicePdf",
	issue: "issueInvoice",
} as const;
