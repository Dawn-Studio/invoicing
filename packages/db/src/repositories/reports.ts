import type {
	ActivityEntry,
	ClientRevenue,
	Conversion,
	Converter,
	DashboardReport,
	InvoiceSummary,
	MoneyTotal,
	MonthTotals,
	PeriodReport,
	TaxSummaryRow,
} from "@dawnstudio/core";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { clients, invoiceEvents, invoiceItems, invoices, payments } from "../schema";
import type { RepositoryContext } from "./context";

/**
 * Read-only figures for the dashboard, reports and exports. Every amount is in one currency:
 * money in different currencies is never added up. "Invoiced" counts issued and paid invoices
 * by issue date (void and drafts excluded); "received" counts payments by the date they arrived.
 */

const BILLED = ["issued", "paid"] as const;

/** Events that say something on their own; exports and draft creation are noise in a feed. */
const FEED_EVENTS = [
	"issued",
	"payment",
	"paymentRemoved",
	"paid",
	"unpaid",
	"sent",
	"voided",
	"paymentLinkCreated",
] as const;

/** The ISO date `days` after `date`. */
export function addDays(date: string, days: number): string {
	const next = new Date(`${date}T00:00:00Z`);
	next.setUTCDate(next.getUTCDate() + days);
	return next.toISOString().slice(0, 10);
}

/** Summaries converted into the workspace's currency, and how (for the note under them). */
export interface ReportConversion {
	converter: Converter;
	info: Conversion;
}

/**
 * The currency an amount is counted in: converted into the workspace's currency at the rate
 * of `date` when there's a converter and a rate, else left in its own currency.
 */
function counted(
	conversion: ReportConversion | null | undefined,
	currency: string,
	amount: number,
	date: string,
): { currency: string; amount: number } {
	if (!conversion) return { currency, amount };
	const converted = conversion.converter.convert(amount, currency, date);
	return converted === null
		? { currency, amount }
		: { currency: conversion.converter.target, amount: converted };
}

/**
 * Sums kept apart per currency, listed in the given order (most used first), skipping
 * currencies that come to nothing. With a conversion, everything that has a rate is added
 * up in the workspace's currency; only currencies without one stay apart.
 */
class CurrencyTotals {
	private readonly sums = new Map<string, number>();
	private count = 0;
	constructor(
		private readonly order: string[],
		private readonly conversion?: ReportConversion | null,
	) {}

	/** `date` picks the exchange rate: when the money moved, or today for open balances. */
	add(currency: string, amount: number, date: string, count = 1) {
		const money = counted(this.conversion, currency, amount, date);
		this.sums.set(money.currency, (this.sums.get(money.currency) ?? 0) + money.amount);
		this.count += count;
	}

	toJSON(): MoneyTotal {
		const rank = (currency: string) => {
			const index = this.order.indexOf(currency);
			return index === -1 ? this.order.length : index;
		};
		const amounts = [...this.sums]
			.filter(([, amount]) => amount !== 0)
			.sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
			.map(([currency, amount]) => ({ currency, amount }));
		return { amounts, count: this.count };
	}
}

/** "YYYY-MM" months ending with the one `today` falls in, oldest first. */
export function lastMonths(today: string, count: number): string[] {
	const [year = 0, month = 1] = today.split("-").map(Number);
	return Array.from({ length: count }, (_, i) => {
		const date = new Date(Date.UTC(year, month - 1 - (count - 1 - i), 1));
		return date.toISOString().slice(0, 7);
	});
}

export function reportRepository(ctx: RepositoryContext) {
	const { db, today } = ctx;

	const clientName = sql<
		string | null
	>`coalesce(json_extract(${invoices.snapshot}, '$.client.name'), ${clients.name})`;

	/** Currencies with issued invoices, the most used first. */
	const currencies = (): string[] =>
		db
			.select({ currency: invoices.currency, n: sql<number>`count(*)` })
			.from(invoices)
			.where(ne(invoices.status, "draft"))
			.groupBy(invoices.currency)
			.orderBy(desc(sql`count(*)`), asc(invoices.currency))
			.all()
			.map((row) => row.currency);

	/** The requested currency, else the most used one, else the fallback (profile default). */
	const pickCurrency = (all: string[], requested: string | undefined, fallback: string) =>
		requested ?? all[0] ?? fallback;

	/** The columns of an invoice list row. */
	const summary = {
		id: invoices.id,
		number: invoices.number,
		status: invoices.status,
		clientId: invoices.clientId,
		clientName,
		currency: invoices.currency,
		issueDate: invoices.issueDate,
		dueDate: invoices.dueDate,
		total: invoices.total,
		amountPaid: invoices.amountPaid,
		updatedAt: invoices.updatedAt,
	};

	return {
		currencies,

		/**
		 * Today and the business at a glance, across every currency: each total is split by
		 * currency (never added up), lists hold invoices in any currency.
		 */
		dashboard({
			fallback,
			conversion,
		}: {
			fallback: string;
			/** Adds every currency up in the workspace's; without it, each is kept apart. */
			conversion?: ReportConversion | null;
		}) {
			const all = currencies();
			const date = today();
			const year = date.slice(0, 4);
			const month = date.slice(0, 7);
			const lastMonth = lastMonths(date, 2)[0] ?? month;
			const weekEnd = addDays(date, 7);
			// Converted totals lead; currencies without a rate follow, most used first.
			const target = conversion?.converter.target;
			const order = target ? [target, ...all.filter((c) => c !== target)] : all;
			const totals = (): CurrencyTotals => new CurrencyTotals(order, conversion);

			const open = db
				.select(summary)
				.from(invoices)
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(eq(invoices.status, "issued"))
				.orderBy(asc(invoices.dueDate), asc(invoices.number))
				.all() satisfies InvoiceSummary[];

			// Open balances are worth what they'd fetch today.
			const outstanding = totals();
			const overdue = totals();
			const dueSoonTotal = totals();
			for (const invoice of open) {
				const balance = invoice.total - invoice.amountPaid;
				outstanding.add(invoice.currency, balance, date);
				if (invoice.dueDate < date) overdue.add(invoice.currency, balance, date);
				else if (invoice.dueDate <= weekEnd) dueSoonTotal.add(invoice.currency, balance, date);
			}

			/** Payments in a range, each at its day's rate; the count is of invoices paid towards. */
			const paymentsBetween = (from: string, to: string) =>
				db
					.select({
						invoiceId: payments.invoiceId,
						currency: invoices.currency,
						date: payments.date,
						amount: payments.amount,
					})
					.from(payments)
					.innerJoin(invoices, eq(payments.invoiceId, invoices.id))
					.where(and(gte(payments.date, from), lte(payments.date, to)))
					.all();
			const received = (from: string, to: string) => {
				const result = totals();
				const seen = new Set<string>();
				for (const row of paymentsBetween(from, to)) {
					result.add(row.currency, row.amount, row.date, seen.has(row.invoiceId) ? 0 : 1);
					seen.add(row.invoiceId);
				}
				return result.toJSON();
			};

			/** Issued and paid invoices in a range of issue dates, each at its issue day's rate. */
			const billedBetween = (from: string, to: string) =>
				db
					.select({
						currency: invoices.currency,
						issueDate: invoices.issueDate,
						total: invoices.total,
					})
					.from(invoices)
					.where(
						and(
							inArray(invoices.status, [...BILLED]),
							gte(invoices.issueDate, from),
							lte(invoices.issueDate, to),
						),
					)
					.all();
			const invoicedThisYear = totals();
			for (const row of billedBetween(`${year}-01-01`, date)) {
				invoicedThisYear.add(row.currency, row.total, row.issueDate);
			}

			// The last 12 months per currency shown: the workspace's (converted) and any without a rate.
			const monthKeys = lastMonths(date, 12);
			const first = `${monthKeys[0]}-01`;
			const byCurrency = new Map<string, Map<string, MonthTotals>>();
			const monthOf = (currency: string, key: string) => {
				let months = byCurrency.get(currency);
				if (!months) {
					months = new Map(monthKeys.map((k) => [k, { month: k, invoiced: 0, received: 0 }]));
					byCurrency.set(currency, months);
				}
				return months.get(key);
			};
			for (const row of billedBetween(first, date)) {
				const money = counted(conversion, row.currency, row.total, row.issueDate);
				const entry = monthOf(money.currency, row.issueDate.slice(0, 7));
				if (entry) entry.invoiced += money.amount;
			}
			for (const row of paymentsBetween(first, date)) {
				const money = counted(conversion, row.currency, row.amount, row.date);
				const entry = monthOf(money.currency, row.date.slice(0, 7));
				if (entry) entry.received += money.amount;
			}
			const rank = (currency: string) => {
				const index = order.indexOf(currency);
				return index === -1 ? order.length : index;
			};

			const drafts = db
				.select({ n: sql<number>`count(*)` })
				.from(invoices)
				.where(eq(invoices.status, "draft"))
				.get();
			const recentDrafts = db
				.select(summary)
				.from(invoices)
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(eq(invoices.status, "draft"))
				.orderBy(desc(invoices.updatedAt))
				.limit(3)
				.all() satisfies InvoiceSummary[];

			const activity: ActivityEntry[] = db
				.select({
					id: invoiceEvents.id,
					invoiceId: invoiceEvents.invoiceId,
					type: invoiceEvents.type,
					payload: invoiceEvents.payload,
					createdAt: invoiceEvents.createdAt,
					number: invoices.number,
					clientName,
					currency: invoices.currency,
				})
				.from(invoiceEvents)
				.innerJoin(invoices, eq(invoiceEvents.invoiceId, invoices.id))
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(inArray(invoiceEvents.type, [...FEED_EVENTS]))
				.orderBy(desc(invoiceEvents.createdAt), desc(invoiceEvents.id))
				.limit(8)
				.all()
				.map((row) => ({ ...row, type: row.type as ActivityEntry["type"] }));

			return {
				currency: target ?? all[0] ?? fallback,
				currencies: all,
				conversion: conversion?.info ?? null,
				outstanding: outstanding.toJSON(),
				overdue: overdue.toJSON(),
				receivedToday: received(date, date),
				receivedThisMonth: received(`${month}-01`, `${month}-31`),
				receivedLastMonth: received(`${lastMonth}-01`, `${lastMonth}-31`),
				receivedThisYear: received(`${year}-01-01`, `${year}-12-31`),
				invoicedThisYear: invoicedThisYear.toJSON(),
				months: [...byCurrency]
					.sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
					.map(([currency, months]) => ({ currency, months: [...months.values()] })),
				overdueInvoices: open.filter((invoice) => invoice.dueDate < date).slice(0, 5),
				dueSoon: open
					.filter((invoice) => invoice.dueDate >= date && invoice.dueDate <= weekEnd)
					.slice(0, 5),
				dueSoonTotal: dueSoonTotal.toJSON(),
				draftCount: drafts?.n ?? 0,
				drafts: recentDrafts,
				activity,
				today: date,
			} satisfies DashboardReport;
		},

		/**
		 * A period's figures. With a conversion and no currency asked for: every currency, added
		 * up in the workspace's (invoices at their issue day's rate, payments at theirs, open
		 * balances at today's). Otherwise one currency as it was invoiced.
		 */
		period({
			currency: requested,
			fallback,
			from,
			to,
			conversion,
		}: {
			currency?: string;
			fallback: string;
			from: string;
			to: string;
			conversion?: ReportConversion | null;
		}): PeriodReport {
			const all = currencies();
			const converting = requested === undefined && conversion ? conversion : null;
			const currency = converting
				? converting.converter.target
				: pickCurrency(all, requested, fallback);
			const date = today();
			/** Currencies left out of a converted report for want of a rate. */
			const skipped = new Set<string>();
			const inCurrency = (amount: number, from: string, on: string): number | null => {
				if (!converting) return amount;
				const value = converting.converter.convert(amount, from, on);
				if (value === null) skipped.add(from);
				return value;
			};

			const billed = db
				.select({
					id: invoices.id,
					clientId: invoices.clientId,
					clientName,
					currency: invoices.currency,
					issueDate: invoices.issueDate,
					total: invoices.total,
					amountPaid: invoices.amountPaid,
					subtotal: invoices.subtotal,
					discountTotal: invoices.discountTotal,
					taxes: invoices.taxes,
					taxTotal: invoices.taxTotal,
				})
				.from(invoices)
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(
					and(
						inArray(invoices.status, [...BILLED]),
						converting ? undefined : eq(invoices.currency, currency),
						gte(invoices.issueDate, from),
						lte(invoices.issueDate, to),
					),
				)
				.all();

			const clientKey = (id: string | null, name: string | null) => id ?? `name:${name ?? ""}`;
			const byClient = new Map<string, ClientRevenue>();
			const clientEntry = (id: string | null, name: string | null) => {
				const key = clientKey(id, name);
				let entry = byClient.get(key);
				if (!entry) {
					entry = {
						clientId: id,
						name: name ?? "No client",
						invoiceCount: 0,
						invoiced: 0,
						received: 0,
						outstanding: 0,
					};
					byClient.set(key, entry);
				}
				return entry;
			};

			const byRate = new Map<number, TaxSummaryRow>();
			const invoiced = { amount: 0, count: 0 };
			let taxTotal = 0;
			for (const invoice of billed) {
				const total = inCurrency(invoice.total, invoice.currency, invoice.issueDate);
				if (total === null) continue;
				// Same currency and day as the total, so these convert too.
				const at = (amount: number) =>
					inCurrency(amount, invoice.currency, invoice.issueDate) ?? amount;
				invoiced.amount += total;
				invoiced.count++;
				taxTotal += at(invoice.taxTotal);
				const entry = clientEntry(invoice.clientId, invoice.clientName);
				entry.invoiceCount++;
				entry.invoiced += total;
				entry.outstanding +=
					inCurrency(invoice.total - invoice.amountPaid, invoice.currency, date) ?? 0;
				// Untaxed lines aren't stored per rate; they're the net the taxed bases don't cover.
				const taxedBase = invoice.taxes.reduce((sum, tax) => sum + tax.base, 0);
				const untaxed = invoice.subtotal - invoice.discountTotal - taxedBase;
				const rates = (
					untaxed !== 0 ? [...invoice.taxes, { rate: 0, base: untaxed, amount: 0 }] : invoice.taxes
				).map((tax) => ({ rate: tax.rate, base: at(tax.base), amount: at(tax.amount) }));
				for (const tax of rates) {
					const row = byRate.get(tax.rate) ?? {
						rate: tax.rate,
						base: 0,
						amount: 0,
						invoiceCount: 0,
					};
					row.base += tax.base;
					row.amount += tax.amount;
					row.invoiceCount++;
					byRate.set(tax.rate, row);
				}
			}

			const paid = db
				.select({
					invoiceId: payments.invoiceId,
					clientId: invoices.clientId,
					clientName,
					currency: invoices.currency,
					date: payments.date,
					amount: payments.amount,
				})
				.from(payments)
				.innerJoin(invoices, eq(payments.invoiceId, invoices.id))
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(
					and(
						converting ? undefined : eq(invoices.currency, currency),
						gte(payments.date, from),
						lte(payments.date, to),
					),
				)
				.all();
			const paidInvoices = new Set<string>();
			let receivedAmount = 0;
			for (const payment of paid) {
				const amount = inCurrency(payment.amount, payment.currency, payment.date);
				if (amount === null) continue;
				receivedAmount += amount;
				paidInvoices.add(payment.invoiceId);
				clientEntry(payment.clientId, payment.clientName).received += amount;
			}

			return {
				currency,
				currencies: all,
				conversion: converting?.info ?? null,
				unconverted: [...skipped].sort(),
				from,
				to,
				invoiced,
				received: { amount: receivedAmount, count: paidInvoices.size },
				taxTotal,
				clients: [...byClient.values()].sort(
					(a, b) =>
						b.invoiced - a.invoiced || b.received - a.received || a.name.localeCompare(b.name),
				),
				taxes: [...byRate.values()].sort((a, b) => b.rate - a.rate),
			};
		},

		/** Issued, paid and void invoices issued in the period, with items, for CSV export. */
		invoicesForExport({ from, to }: { from: string; to: string }) {
			const rows = db
				.select({
					id: invoices.id,
					number: invoices.number,
					status: invoices.status,
					clientName,
					currency: invoices.currency,
					issueDate: invoices.issueDate,
					dueDate: invoices.dueDate,
					subtotal: invoices.subtotal,
					discountTotal: invoices.discountTotal,
					taxTotal: invoices.taxTotal,
					total: invoices.total,
					amountPaid: invoices.amountPaid,
					paidAt: invoices.paidAt,
				})
				.from(invoices)
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(
					and(
						ne(invoices.status, "draft"),
						gte(invoices.issueDate, from),
						lte(invoices.issueDate, to),
					),
				)
				.orderBy(asc(invoices.issueDate), asc(invoices.number))
				.all();
			const ids = rows.map((row) => row.id);
			const items =
				ids.length === 0
					? []
					: db
							.select()
							.from(invoiceItems)
							.where(inArray(invoiceItems.invoiceId, ids))
							.orderBy(asc(invoiceItems.position))
							.all();
			return rows.map((row) => ({
				...row,
				items: items.filter((item) => item.invoiceId === row.id),
			}));
		},

		/** Payments dated in the period, with their invoice's number, client and currency. */
		paymentsForExport({ from, to }: { from: string; to: string }) {
			return db
				.select({
					date: payments.date,
					number: invoices.number,
					clientName,
					currency: invoices.currency,
					amount: payments.amount,
					method: payments.method,
					note: payments.note,
				})
				.from(payments)
				.innerJoin(invoices, eq(payments.invoiceId, invoices.id))
				.leftJoin(clients, eq(invoices.clientId, clients.id))
				.where(and(gte(payments.date, from), lte(payments.date, to)))
				.orderBy(asc(payments.date), asc(invoices.number))
				.all();
		},
	};
}

export type ExportInvoice = ReturnType<
	ReturnType<typeof reportRepository>["invoicesForExport"]
>[number];
export type ExportPayment = ReturnType<
	ReturnType<typeof reportRepository>["paymentsForExport"]
>[number];
