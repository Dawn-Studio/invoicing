import { describe, expect, it } from "vitest";
import { createConverter, latestRateDay, type RateTable } from "./exchange";

const table: RateTable = {
	base: "EUR",
	days: {
		"2026-11-13": { USD: 1.1, CAD: 1.5, JPY: 160 },
		"2026-11-16": { USD: 1.2, CAD: 1.6, JPY: 170 },
	},
};

describe("createConverter", () => {
	it("converts through the base, minding each currency's minor units", () => {
		const toCad = createConverter(table, "CAD");
		// 120.00 USD = 100 EUR = 160.00 CAD on the 16th.
		expect(toCad.convert(12_000, "USD", "2026-11-16")).toBe(16_000);
		// 100 EUR straight from the base.
		expect(toCad.convert(10_000, "EUR", "2026-11-16")).toBe(16_000);
		// JPY has no minor units: ¥17,000 = 100 EUR = 160.00 CAD.
		expect(toCad.convert(17_000, "JPY", "2026-11-16")).toBe(16_000);
		expect(createConverter(table, "JPY").convert(16_000, "CAD", "2026-11-16")).toBe(17_000);
		expect(createConverter(table, "EUR").convert(11_000, "USD", "2026-11-13")).toBe(10_000);
	});

	it("uses the last published day for weekends, and the first for older dates", () => {
		const toCad = createConverter(table, "CAD");
		// Sunday the 15th: Friday the 13th's rates.
		expect(toCad.convert(11_000, "USD", "2026-11-15")).toBe(15_000);
		expect(toCad.convert(11_000, "USD", "2020-01-01")).toBe(15_000);
		expect(toCad.convert(12_000, "USD", "2027-01-01")).toBe(16_000);
	});

	it("leaves amounts alone in the target currency and gives up without a rate", () => {
		const toCad = createConverter(table, "CAD");
		expect(toCad.convert(123, "CAD", "2026-11-16")).toBe(123);
		expect(toCad.convert(100, "XAF", "2026-11-16")).toBeNull();
		expect(
			createConverter({ base: "EUR", days: {} }, "CAD").convert(100, "USD", "2026-11-16"),
		).toBe(null);
	});

	it("finds the newest day", () => {
		expect(latestRateDay(table)).toBe("2026-11-16");
		expect(latestRateDay({ base: "EUR", days: {} })).toBeNull();
	});
});
