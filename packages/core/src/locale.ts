import { z } from "zod";
import { currencyExponent } from "./currency";
import { formatQuantity, formatRate, fromMinor } from "./money";

/**
 * The languages an invoice can be printed in. Each is a full locale, not just a language:
 * the region decides number and date formats ("1.217,00 €" vs "€1,217.00"), and both
 * have to be fixed so an issued invoice prints the same on every computer.
 *
 * Adding a locale is safe; removing or renaming one is not (issued invoices name theirs).
 */
export const INVOICE_LOCALES = [
	"en-GB",
	"en-US",
	"de-DE",
	"fr-FR",
	"es-ES",
	"nl-NL",
	"pl-PL",
	"uk-UA",
] as const;
export type InvoiceLocale = (typeof INVOICE_LOCALES)[number];

export const DEFAULT_INVOICE_LOCALE: InvoiceLocale = "en-GB";

/**
 * What snapshots issued before invoices had a language render in. They printed English
 * words; the number format was whatever the computer used, which can't be recovered.
 */
export const LEGACY_INVOICE_LOCALE: InvoiceLocale = "en-GB";

export const invoiceLocaleSchema = z.enum(INVOICE_LOCALES);

/** Names for pickers, each in its own language so a client's language is recognisable. */
export const INVOICE_LOCALE_NAMES: Record<InvoiceLocale, string> = {
	"en-GB": "English (UK)",
	"en-US": "English (US)",
	"de-DE": "Deutsch",
	"fr-FR": "Français",
	"es-ES": "Español",
	"nl-NL": "Nederlands",
	"pl-PL": "Polski",
	"uk-UA": "Українська",
};

export const isInvoiceLocale = (value: unknown): value is InvoiceLocale =>
	typeof value === "string" && (INVOICE_LOCALES as readonly string[]).includes(value);

/** Unknown values (missing, or from a newer version) fall back to the legacy locale. */
export const resolveInvoiceLocale = (value: unknown): InvoiceLocale =>
	isInvoiceLocale(value) ? value : LEGACY_INVOICE_LOCALE;

/** The supported locale closest to a system one ("de-AT" → "de-DE", "en" → "en-GB"). */
export function matchInvoiceLocale(system: string | undefined): InvoiceLocale {
	if (!system) return DEFAULT_INVOICE_LOCALE;
	const exact = INVOICE_LOCALES.find((locale) => locale.toLowerCase() === system.toLowerCase());
	if (exact) return exact;
	const language = system.split(/[-_]/)[0]?.toLowerCase();
	return (
		INVOICE_LOCALES.find((locale) => locale.startsWith(`${language}-`)) ?? DEFAULT_INVOICE_LOCALE
	);
}

/** Formatting for one invoice locale. Never uses the computer's own settings. */
export interface InvoiceFormat {
	locale: InvoiceLocale;
	/** "€1,217.00" / "1.217,00 €" */
	money(minor: number, currency: string): string;
	/** "1,217.00": the figure without a symbol, for table cells. */
	figure(minor: number, currency: string): string;
	/** "3 December 2026" / "3. Dezember 2026" */
	date(iso: string): string;
	quantity(value: number): string;
	/** Basis points as a percentage: "20%" / "20 %". */
	percent(rate: number): string;
}

const formats = new Map<InvoiceLocale, InvoiceFormat>();

export function invoiceFormat(locale: InvoiceLocale): InvoiceFormat {
	let format = formats.get(locale);
	if (format) return format;

	const dates = new Intl.DateTimeFormat(locale, {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
	const quantities = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
	const percents = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
	// Per currency: the exponent and symbol differ.
	const moneyFormats = new Map<string, Intl.NumberFormat>();
	const figureFormats = new Map<number, Intl.NumberFormat>();

	format = {
		locale,
		money(minor, currency) {
			let formatter = moneyFormats.get(currency);
			if (!formatter) {
				const digits = currencyExponent(currency);
				formatter = new Intl.NumberFormat(locale, {
					style: "currency",
					currency,
					currencyDisplay: "narrowSymbol",
					minimumFractionDigits: digits,
					maximumFractionDigits: digits,
				});
				moneyFormats.set(currency, formatter);
			}
			return formatter.format(fromMinor(minor, currency) as Intl.StringNumericLiteral);
		},
		figure(minor, currency) {
			const digits = currencyExponent(currency);
			let formatter = figureFormats.get(digits);
			if (!formatter) {
				formatter = new Intl.NumberFormat(locale, {
					minimumFractionDigits: digits,
					maximumFractionDigits: digits,
				});
				figureFormats.set(digits, formatter);
			}
			return formatter.format(fromMinor(minor, currency) as Intl.StringNumericLiteral);
		},
		date: (iso) => dates.format(new Date(`${iso}T00:00:00Z`)),
		quantity: (value) => quantities.format(formatQuantity(value) as Intl.StringNumericLiteral),
		// formatRate gives "20" or "7.5"; dividing a decimal string by 100 stays exact in Intl.
		percent: (rate) => percents.format(`${formatRate(rate)}E-2` as Intl.StringNumericLiteral),
	};
	formats.set(locale, format);
	return format;
}
