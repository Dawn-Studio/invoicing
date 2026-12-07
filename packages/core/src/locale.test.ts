import { describe, expect, it } from "vitest";
import { INVOICE_LOCALES, invoiceFormat, matchInvoiceLocale } from "./locale";

// Intl output uses narrow no-break spaces in some locales; compare with plain spaces.
const plain = (text: string) => text.replaceAll(/[  ]/g, " ");

describe("invoice formats", () => {
	it("formats money and dates by the invoice's locale, not the computer's", () => {
		expect(invoiceFormat("en-GB").money(121_700, "EUR")).toBe("€1,217.00");
		expect(plain(invoiceFormat("de-DE").money(121_700, "EUR"))).toBe("1.217,00 €");
		expect(plain(invoiceFormat("fr-FR").money(121_700, "EUR"))).toBe("1 217,00 €");
		expect(invoiceFormat("en-GB").date("2026-12-03")).toBe("3 December 2026");
		expect(invoiceFormat("en-US").date("2026-12-03")).toBe("December 3, 2026");
		expect(invoiceFormat("de-DE").date("2026-12-03")).toBe("3. Dezember 2026");
	});

	it("keeps the currency's minor digits", () => {
		expect(invoiceFormat("en-GB").money(1_217, "JPY")).toBe("¥1,217");
		expect(plain(invoiceFormat("de-DE").figure(121_750, "EUR"))).toBe("1.217,50");
	});

	it("formats quantities and rates exactly", () => {
		expect(invoiceFormat("de-DE").quantity(1_500)).toBe("1,5");
		expect(invoiceFormat("en-GB").percent(2_000)).toBe("20%");
		expect(plain(invoiceFormat("fr-FR").percent(550))).toBe("5,5 %");
	});

	it("works for every supported locale", () => {
		for (const locale of INVOICE_LOCALES) {
			const format = invoiceFormat(locale);
			expect(format.money(100, "EUR")).toMatch(/1/);
			expect(format.date("2026-01-31")).toMatch(/2026/);
		}
	});

	it("matches system locales to the closest supported one", () => {
		expect(matchInvoiceLocale("de-AT")).toBe("de-DE");
		expect(matchInvoiceLocale("en-US")).toBe("en-US");
		expect(matchInvoiceLocale("en")).toBe("en-GB");
		expect(matchInvoiceLocale("uk")).toBe("uk-UA");
		expect(matchInvoiceLocale("ja-JP")).toBe("en-GB");
		expect(matchInvoiceLocale(undefined)).toBe("en-GB");
	});
});
