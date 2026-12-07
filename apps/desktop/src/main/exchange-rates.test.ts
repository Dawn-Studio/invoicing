import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createExchangeRates } from "./exchange-rates";

const reply = (rates: Record<string, Record<string, number>>) =>
	new Response(JSON.stringify({ amount: 1, base: "EUR", rates }));

describe("exchange rates", () => {
	const file = () => join(mkdtempSync(join(tmpdir(), "rates-")), "exchange-rates.json");

	it("fetches what's missing, stores it, and serves it from the file after", async () => {
		const path = file();
		const fetch = vi.fn(async () => reply({ "2026-11-16": { USD: 1.1 } }));
		const rates = createExchangeRates({ file: path, fetch, now: () => 1_000 });

		expect(await rates.ratesFrom("2026-11-01")).toEqual({
			base: "EUR",
			days: { "2026-11-16": { USD: 1.1 } },
		});
		expect(fetch).toHaveBeenCalledWith(
			"https://api.frankfurter.dev/v1/2026-11-01..?base=EUR",
			expect.anything(),
		);
		expect(JSON.parse(readFileSync(path, "utf8")).from).toBe("2026-11-01");

		// Covered and fresh: no request, even from a new instance reading the file.
		const again = createExchangeRates({ file: path, fetch, now: () => 2_000 });
		await again.ratesFrom("2026-11-05");
		expect(fetch).toHaveBeenCalledTimes(1);

		// Further back than stored: fetched, and merged with what was there.
		fetch.mockResolvedValueOnce(reply({ "2026-10-01": { USD: 1.2 } }));
		expect(Object.keys((await again.ratesFrom("2026-10-01"))?.days ?? {})).toEqual([
			"2026-11-16",
			"2026-10-01",
		]);
	});

	it("refreshes stale rates in the background from the newest stored day", async () => {
		let time = 0;
		const fetch = vi.fn(async () => reply({ "2026-11-16": { USD: 1.1 } }));
		const rates = createExchangeRates({ file: file(), fetch, now: () => time });
		await rates.ratesFrom("2026-11-01");
		time = 7 * 60 * 60_000;
		fetch.mockResolvedValueOnce(reply({ "2026-11-17": { USD: 1.3 } }));
		// Answers straight away with what it has.
		expect(Object.keys((await rates.ratesFrom("2026-11-01"))?.days ?? {})).toEqual(["2026-11-16"]);
		expect(fetch).toHaveBeenLastCalledWith(
			"https://api.frankfurter.dev/v1/2026-11-16..?base=EUR",
			expect.anything(),
		);
		await vi.waitFor(async () =>
			expect(Object.keys((await rates.ratesFrom("2026-11-01"))?.days ?? {})).toContain(
				"2026-11-17",
			),
		);
	});

	it("gives null offline with nothing stored", async () => {
		const path = file();
		const offline = vi.fn(async () => {
			throw new TypeError("fetch failed");
		});
		expect(await createExchangeRates({ file: path, fetch: offline }).ratesFrom("2026-11-01")).toBe(
			null,
		);
	});
});
