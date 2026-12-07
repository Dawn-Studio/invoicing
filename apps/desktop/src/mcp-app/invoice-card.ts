import {
	App,
	applyDocumentTheme,
	applyHostFonts,
	applyHostStyleVariables,
	type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import "./invoice-card.css";
import { CARD_TOOLS, type InvoiceCard } from "../shared/invoice-card";

/**
 * The invoice card Claude shows under invoice tool calls (an MCP App, in the host's sandboxed
 * iframe). It draws `structuredContent.invoice` and offers the next steps: issue a draft,
 * save the PDF, send or open it in Invoicing. Actions call the app's tools back through the
 * host; the card never talks to the app directly.
 */

type Action = "open" | "issue" | "download" | "send";

const root = document.getElementById("root") as HTMLElement;
const app = new App({ name: "Invoicing", version: "1.0.0" }, {}, { autoResize: true });

let card: InvoiceCard | null = null;
let busy: Action | null = null;
let note: { kind: "info" | "error"; text: string } | null = null;
let locale: string | undefined;

/** Lucide icons (ISC), inline: the card can't load anything from outside. */
const ICONS = {
	open: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
	download:
		'<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
	send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
	issue: '<path d="M20 6 9 17l-5-5"/>',
	spinner: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
};

function icon(name: keyof typeof ICONS) {
	const span = document.createElement("span");
	span.className = name === "spinner" ? "icon spin" : "icon";
	span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
	return span;
}

/** A small element builder; text always goes in as text, never as HTML. */
function h<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	props: { class?: string; text?: string; title?: string } = {},
	...children: (Node | string | null | false)[]
): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (props.class) element.className = props.class;
	if (props.text !== undefined) element.textContent = props.text;
	if (props.title) element.title = props.title;
	for (const child of children) {
		if (child) element.append(child);
	}
	return element;
}

const formatDate = (iso: string) =>
	new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(
		new Date(`${iso}T00:00:00Z`),
	);

const STATUS: Record<InvoiceCard["status"], string> = {
	draft: "Draft",
	issued: "Issued",
	paid: "Paid",
	void: "Void",
};

function render() {
	root.replaceChildren();
	if (!card) {
		root.append(
			h("div", { class: "card loading" }, h("div", { class: "muted", text: "Loading invoice…" })),
		);
		return;
	}
	const c = card;
	const status = c.overdue ? "overdue" : c.status;
	const header = h(
		"div",
		{ class: "header" },
		h(
			"div",
			{ class: "title" },
			h("span", { class: `badge ${status}`, text: c.overdue ? "Overdue" : STATUS[c.status] }),
			h("span", { class: "number", text: c.number ?? "Draft invoice" }),
		),
		h("span", { class: "muted small", text: c.workspace }),
	);

	const amount = h(
		"div",
		{ class: "amount-row" },
		h(
			"div",
			{},
			h("div", {
				class: "muted small",
				text: c.client ? `Billed to ${c.client}` : "No client yet",
			}),
			h("div", {
				class: "amount",
				text: c.status === "issued" && c.paid ? c.balance : c.total,
			}),
			c.status === "issued" && c.paid
				? h("div", { class: "muted small", text: `${c.paid} of ${c.total} paid` })
				: null,
		),
		h(
			"dl",
			{ class: "dates" },
			h("dt", { text: "Issued" }),
			h("dd", { text: c.status === "draft" ? "—" : formatDate(c.issueDate) }),
			h("dt", { text: "Due" }),
			h("dd", { class: c.overdue ? "danger" : "", text: formatDate(c.dueDate) }),
		),
	);

	const shown = c.items.slice(0, 6);
	const lines = h(
		"table",
		{ class: "lines" },
		h(
			"tbody",
			{},
			...shown.map((item) =>
				h(
					"tr",
					{},
					h("td", { class: "desc", text: item.description || "Untitled line" }),
					h("td", { class: "qty muted", text: `${item.quantity} × ${item.unitPrice}` }),
					h("td", { class: "num", text: item.amount }),
				),
			),
			c.items.length > shown.length
				? h(
						"tr",
						{},
						h("td", {
							class: "muted",
							text: `and ${c.items.length - shown.length} more`,
						}),
						h("td"),
						h("td"),
					)
				: null,
		),
		h(
			"tfoot",
			{},
			c.discount
				? h(
						"tr",
						{},
						h("td", { class: "muted", text: "Discount" }),
						h("td"),
						h("td", { class: "num muted", text: c.discount }),
					)
				: null,
			c.tax
				? h(
						"tr",
						{},
						h("td", { class: "muted", text: "Tax" }),
						h("td"),
						h("td", { class: "num muted", text: c.tax }),
					)
				: null,
			h(
				"tr",
				{ class: "total" },
				h("td", { text: "Total" }),
				h("td"),
				h("td", { class: "num", text: c.total }),
			),
		),
	);

	const buttons: HTMLElement[] = [];
	const button = (action: Action, label: string, primary = false, disabled = false) => {
		const element = h(
			"button",
			{ class: primary ? "button primary" : "button" },
			icon(busy === action ? "spinner" : action),
			label,
		);
		element.type = "button";
		element.disabled = busy !== null || disabled;
		element.addEventListener("click", () => void run(action));
		buttons.push(element);
	};
	if (c.status === "draft") {
		button("issue", "Issue invoice", true, c.problems.length > 0);
	}
	if (c.status === "issued" || c.status === "paid") {
		button("download", "Download PDF", c.status === "paid");
	}
	if (c.status === "issued") {
		button("send", c.overdue ? "Send reminder" : "Send", true);
	}
	button("open", c.status === "draft" ? "Edit in Invoicing" : "Show in Invoicing");

	const footer = h("div", { class: "actions" }, ...buttons);
	const message =
		note ?? (c.status === "draft" && c.problems[0] ? { kind: "info", text: c.problems[0] } : null);

	root.append(
		h(
			"div",
			{ class: "card" },
			header,
			amount,
			c.items.length ? lines : h("div", { class: "muted empty", text: "No lines yet" }),
			message ? h("div", { class: `note ${message.kind}`, text: message.text }) : null,
			footer,
		),
	);
}

/** Calls one of the app's tools through the host; results that carry an invoice redraw the card. */
async function call(name: string, args: Record<string, unknown>) {
	const result = await app.callServerTool({ name, arguments: args });
	const text = result.content?.find((part) => part.type === "text");
	if (result.isError) {
		throw new Error(text && "text" in text ? text.text : "That didn't work");
	}
	const next = (result.structuredContent as { invoice?: InvoiceCard } | undefined)?.invoice;
	if (next) card = next;
	return next ?? null;
}

async function run(action: Action) {
	if (!card || busy) return;
	const { id } = card;
	busy = action;
	note = null;
	render();
	try {
		if (action === "issue") {
			const issued = await call(CARD_TOOLS.issue, { id });
			note = { kind: "info", text: `Issued as ${issued?.number ?? "a new invoice"}.` };
			// Let the model know, so it doesn't offer to issue it again.
			void app
				.updateModelContext({
					content: [
						{
							type: "text",
							text: `The user issued invoice ${issued?.number ?? id} (id ${id}) from the invoice card.`,
						},
					],
				})
				.catch(() => undefined);
		} else if (action === "download") {
			const saved = await call(CARD_TOOLS.download, { id });
			note = {
				kind: "info",
				text: saved?.pdf ? `Saved ${saved.pdf.fileName} to ${saved.pdf.folder}.` : "PDF saved.",
			};
		} else {
			await call(CARD_TOOLS.open, { id, ...(action === "send" ? { action: "send" } : {}) });
			note = {
				kind: "info",
				text: action === "send" ? "Opened in Invoicing to send." : "Opened in Invoicing.",
			};
		}
	} catch (error) {
		note = { kind: "error", text: error instanceof Error ? error.message : String(error) };
	} finally {
		busy = null;
		render();
	}
}

function applyContext(context: McpUiHostContext | undefined) {
	if (!context) return;
	if (context.theme) applyDocumentTheme(context.theme);
	if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
	if (context.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
	if (context.locale) locale = context.locale;
}

app.ontoolinput = () => {
	if (!card) render();
};
app.ontoolresult = (result) => {
	const next = (result.structuredContent as { invoice?: InvoiceCard } | undefined)?.invoice;
	if (next) {
		card = next;
		note = null;
	} else if (result.isError) {
		const text = result.content?.find((part) => part.type === "text");
		root.replaceChildren(
			h(
				"div",
				{ class: "card" },
				h("div", { class: "note error", text: text && "text" in text ? text.text : "Failed" }),
			),
		);
		return;
	}
	render();
};
app.onhostcontextchanged = (context) => {
	applyContext(context);
	render();
};

render();
void app.connect().then(() => {
	applyContext(app.getHostContext());
	render();
});
