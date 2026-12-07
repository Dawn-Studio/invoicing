import type { z } from "zod";
import type { Conversion } from "./exchange";
import type {
	catalogItemInputSchema,
	clientInputSchema,
	invoiceItemInputSchema,
	paymentAccountInputSchema,
	paymentInputSchema,
	profileInputSchema,
	taxRateInputSchema,
} from "./schemas";
import type { InvoiceSnapshot } from "./snapshot";
import type { Discount, TaxTotal } from "./totals";

/** Records as the app reads them back. Timestamps are Unix milliseconds. */
interface Timestamps {
	createdAt: number;
	updatedAt: number;
}

export interface BusinessProfile extends z.output<typeof profileInputSchema>, Timestamps {
	id: string;
	/** File name of the logo inside the app's logo folder, or null. */
	logoFile: string | null;
}

export interface PaymentAccount extends z.output<typeof paymentAccountInputSchema>, Timestamps {
	id: string;
	archivedAt: number | null;
}

export interface Client extends z.output<typeof clientInputSchema>, Timestamps {
	id: string;
	archivedAt: number | null;
}

export interface TaxRate extends z.output<typeof taxRateInputSchema>, Timestamps {
	id: string;
	archivedAt: number | null;
}

export interface CatalogItem extends z.output<typeof catalogItemInputSchema>, Timestamps {
	id: string;
	archivedAt: number | null;
}

export const INVOICE_STATUSES = ["draft", "issued", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export interface InvoiceItem extends z.output<typeof invoiceItemInputSchema> {
	id: string;
	position: number;
}

export interface Invoice extends Timestamps {
	id: string;
	/** Assigned when the invoice is issued. */
	number: string | null;
	status: InvoiceStatus;
	clientId: string | null;
	paymentAccountId: string | null;
	currency: string;
	issueDate: string;
	dueDate: string;
	discount: Discount | null;
	notes: string;
	terms: string;
	subtotal: number;
	discountTotal: number;
	taxes: TaxTotal[];
	taxTotal: number;
	total: number;
	/** Sum of recorded payments; the balance due is `total - amountPaid`. */
	amountPaid: number;
	issuedAt: number | null;
	paidAt: number | null;
	voidedAt: number | null;
	items: InvoiceItem[];
	/** Frozen copy of everything printed on the invoice; set when issued, never changed. */
	snapshot: InvoiceSnapshot | null;
}

/** Row shape for invoice lists. */
export interface InvoiceSummary {
	id: string;
	number: string | null;
	status: InvoiceStatus;
	clientId: string | null;
	clientName: string | null;
	currency: string;
	issueDate: string;
	dueDate: string;
	total: number;
	amountPaid: number;
	updatedAt: number;
}

export const INVOICE_EVENT_TYPES = [
	"created",
	"issued",
	"payment",
	"paymentRemoved",
	"paid",
	"unpaid",
	"voided",
	"exported",
	"sent",
	"paymentLinkCreated",
	"paymentLinkDeactivated",
] as const;
export type InvoiceEventType = (typeof INVOICE_EVENT_TYPES)[number];

export interface InvoiceEvent {
	id: string;
	invoiceId: string;
	type: InvoiceEventType;
	payload: Record<string, unknown>;
	createdAt: number;
}

export interface Payment extends z.output<typeof paymentInputSchema> {
	id: string;
	invoiceId: string;
	/** Set for payments a provider reported (e.g. "stripe:cs_…"), so they're recorded once. */
	reference: string | null;
	createdAt: number;
}

/** "error" = the last check or use failed; the message says why. */
export type ConnectionStatus = "connected" | "error";

/**
 * A connected integration (an email service, Stripe, Slack) in a workspace. The secrets (API
 * keys, passwords, tokens) are not here: they stay in this computer's keychain, under
 * `secretRef`.
 */
export interface IntegrationConnection {
	id: string;
	/** Provider id, e.g. "smtp", "resend", "stripe", "slack". */
	provider: string;
	label: string;
	/** Non-secret settings, shaped by the provider. */
	config: Record<string, unknown>;
	secretRef: string;
	status: ConnectionStatus;
	statusMessage: string;
	lastCheckedAt: number | null;
	createdAt: number;
	updatedAt: number;
}

export const PAYMENT_LINK_STATUSES = ["active", "paid", "inactive"] as const;
export type PaymentLinkStatus = (typeof PAYMENT_LINK_STATUSES)[number];

/** A link where the client can pay an invoice online (a Stripe payment link). */
export interface PaymentLink {
	id: string;
	invoiceId: string;
	/** Null once the connection that made it is removed. */
	connectionId: string | null;
	provider: string;
	/** The provider's id for the link. */
	externalId: string;
	url: string;
	/** Minor units of `currency`: the balance when the link was made. */
	amount: number;
	currency: string;
	status: PaymentLinkStatus;
	lastCheckedAt: number | null;
	createdAt: number;
	updatedAt: number;
}

/** Totals for one client in one currency. Drafts and void invoices are not counted. */
export interface ClientCurrencyTotals {
	currency: string;
	/** Issued + paid. */
	billed: number;
	paid: number;
	/** Issued and not yet paid. */
	outstanding: number;
	/** Outstanding and past the due date. */
	overdue: number;
}

export interface ClientStats {
	/** Issued, paid and void invoices. */
	invoiceCount: number;
	draftCount: number;
	lastIssueDate: string | null;
	totals: ClientCurrencyTotals[];
}

export interface ClientImportResult {
	created: number;
	/** Names that already existed (case-insensitive) or appeared twice in the import. */
	skipped: string[];
}

/** Money in one currency, plus how many invoices it comes from. */
export interface AmountCount {
	amount: number;
	count: number;
}

export interface MonthTotals {
	/** "YYYY-MM" */
	month: string;
	/** Issued in that month (void excluded). */
	invoiced: number;
	/** Payments dated in that month. */
	received: number;
}

/** Dashboard figures for one currency. */
/** Money in one currency. */
export interface CurrencyAmount {
	currency: string;
	amount: number;
}

/**
 * A total kept per currency (money in different currencies is never added up), most used
 * currency first, with currencies that come to nothing left out; and how many invoices it covers.
 */
export interface MoneyTotal {
	amounts: CurrencyAmount[];
	count: number;
}

/** The dashboard: today and the business at a glance, across every currency. */
export interface DashboardReport {
	/**
	 * What totals lead with: the workspace's currency when converting, else the most used
	 * one (else the profile's). A zero is shown in it.
	 */
	currency: string;
	/** Set when totals were converted into `currency`; null when each currency stands apart. */
	conversion: Conversion | null;
	/** Currencies with issued invoices, most used first. */
	currencies: string[];
	outstanding: MoneyTotal;
	overdue: MoneyTotal;
	/** Payments dated today, this month, last month and this year. */
	receivedToday: MoneyTotal;
	receivedThisMonth: MoneyTotal;
	receivedLastMonth: MoneyTotal;
	receivedThisYear: MoneyTotal;
	/** Issued this year (void excluded), by issue date. */
	invoicedThisYear: MoneyTotal;
	/** The last 12 months per currency (oldest first, including the current one), in `currencies` order. */
	months: { currency: string; months: MonthTotals[] }[];
	/** Overdue invoices in any currency, longest overdue first (at most 5). */
	overdueInvoices: InvoiceSummary[];
	/** Open invoices due today or in the next 7 days, soonest first (at most 5). */
	dueSoon: InvoiceSummary[];
	/** All of them, not just the five listed. */
	dueSoonTotal: MoneyTotal;
	draftCount: number;
	/** Drafts, most recently edited first (at most 3). */
	drafts: InvoiceSummary[];
	/** What last happened to invoices, newest first (at most 8). */
	activity: ActivityEntry[];
	/** The day the figures are for (ISO), so "today" means the same thing everywhere. */
	today: string;
}

/** An invoice event with enough of its invoice to show it in a feed. */
export interface ActivityEntry extends InvoiceEvent {
	number: string | null;
	clientName: string | null;
	currency: string;
}

export interface ClientRevenue {
	clientId: string | null;
	name: string;
	invoiceCount: number;
	invoiced: number;
	received: number;
	outstanding: number;
}

export interface TaxSummaryRow {
	/** Basis points. */
	rate: number;
	base: number;
	amount: number;
	invoiceCount: number;
}

/** A period's figures for one currency (issue dates for invoiced, payment dates for received). */
export interface PeriodReport {
	currency: string;
	currencies: string[];
	/** Set when every currency was converted into `currency`; null for one currency as invoiced. */
	conversion: Conversion | null;
	/** Currencies left out of a converted report for want of an exchange rate. */
	unconverted: string[];
	from: string;
	to: string;
	invoiced: AmountCount;
	received: AmountCount;
	taxTotal: number;
	clients: ClientRevenue[];
	taxes: TaxSummaryRow[];
}
