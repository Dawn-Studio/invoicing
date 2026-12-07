import { readFileSync, writeFileSync } from "node:fs";
import { latestRateDay, type RateTable } from "@dawnstudio/core";
import { z } from "zod";

/**
 * The European Central Bank's daily reference rates, through Frankfurter (free, no account).
 * Requests carry only dates and a base currency, never anything from the user's invoices.
 * Rates are kept in a file shared by all workspaces, so summaries still convert offline.
 */
export const RATES_SOURCE = "European Central Bank";
const API = "https://api.frankfurter.dev/v1";
/** The ECB's first published day; nothing older exists. */
const FIRST_DAY = "1999-01-04";
/** Checked again after this long; the ECB publishes once a working day, around 16:00 CET. */
const REFRESH_MS = 6 * 60 * 60_000;
const TIMEOUT_MS = 6_000;

const cacheSchema = z.object({
	/** Rates are complete from this day on (the earliest day asked for). */
	from: z.string(),
	checkedAt: z.number(),
	table: z.object({
		base: z.string(),
		days: z.record(z.string(), z.record(z.string(), z.number())),
	}),
});
type Cache = z.infer<typeof cacheSchema>;

const responseSchema = z.object({
	base: z.string(),
	rates: z.record(z.string(), z.record(z.string(), z.number())),
});

export interface ExchangeRates {
	/**
	 * Rates from `from` to today. Fetched when the stored ones don't reach back that far
	 * (waiting for them); refreshed in the background when they're a few hours old. Null when
	 * there are none at all, e.g. offline on first use.
	 */
	ratesFrom(from: string): Promise<RateTable | null>;
}

export function createExchangeRates({
	file,
	fetch: fetchImpl = fetch,
	now = Date.now,
}: {
	file: string;
	fetch?: typeof fetch;
	now?: () => number;
}): ExchangeRates {
	let cache: Cache | null | undefined;
	let pending: Promise<void> | null = null;

	const load = (): Cache | null => {
		if (cache !== undefined) return cache;
		try {
			cache = cacheSchema.parse(JSON.parse(readFileSync(file, "utf8")));
		} catch {
			cache = null;
		}
		return cache;
	};

	const save = (next: Cache) => {
		cache = next;
		try {
			writeFileSync(file, JSON.stringify(next));
		} catch {
			// Kept in memory; it'll be fetched again next launch.
		}
	};

	/** Fetches every published day from `start` on and merges them into what's stored. */
	const fetchFrom = async (start: string) => {
		const response = await fetchImpl(`${API}/${start}..?base=EUR`, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) throw new Error(`Exchange rates: HTTP ${response.status}`);
		const body = responseSchema.parse(await response.json());
		const current = load();
		const from = current && current.from < start ? current.from : start;
		save({
			from,
			checkedAt: now(),
			table: { base: body.base, days: { ...current?.table.days, ...body.rates } },
		});
	};

	/** One request at a time; later callers share it. */
	const refresh = (start: string) => {
		pending ??= fetchFrom(start).finally(() => {
			pending = null;
		});
		return pending;
	};

	return {
		async ratesFrom(requested) {
			const from = requested < FIRST_DAY ? FIRST_DAY : requested;
			const stored = load();
			if (!stored || stored.from > from) {
				try {
					await refresh(from);
				} catch {
					// Offline or the service is down: use whatever is stored.
				}
			} else if (now() - stored.checkedAt > REFRESH_MS) {
				// From the newest stored day, in case it was revised; the old rates do for now.
				void refresh(latestRateDay(stored.table) ?? from).catch(() => {});
			}
			const table = load()?.table;
			return table && latestRateDay(table) ? table : null;
		},
	};
}
