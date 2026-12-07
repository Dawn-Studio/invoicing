import { currencyExponent } from "./currency";

/**
 * Daily reference rates against one base currency (the ECB publishes against EUR): how many
 * units of each currency one unit of the base buys, on each day there was a publication.
 */
export interface RateTable {
	base: string;
	/** "YYYY-MM-DD" → currency → units per one `base`. */
	days: Record<string, Record<string, number>>;
}

/** How summaries were converted, for the note under them. */
export interface Conversion {
	/** The workspace's currency, that everything is shown in. */
	currency: string;
	/** Who published the rates, e.g. "European Central Bank". */
	source: string;
	/** The newest day a rate is from. */
	asOf: string;
}

/** Converts amounts (minor units) into one currency at the rate of a given day. */
export interface Converter {
	target: string;
	/**
	 * `amount` minor units of `from`, in minor units of the target, at the rate published on
	 * `date` (or the last day before it, for weekends and holidays). Null with no rate for it.
	 */
	convert(amount: number, from: string, date: string): number | null;
}

/** The last day in `days` (sorted) that's on or before `date`; null when all are later. */
function dayOnOrBefore(days: string[], date: string): string | null {
	let low = 0;
	let high = days.length - 1;
	let found: string | null = null;
	while (low <= high) {
		const middle = (low + high) >> 1;
		const day = days[middle] as string;
		if (day <= date) {
			found = day;
			low = middle + 1;
		} else {
			high = middle - 1;
		}
	}
	return found;
}

/**
 * A converter into `target` from a rate table. Dates before the table's first day use its
 * first day: a slightly wrong rate beats leaving old money out of a total.
 */
export function createConverter(table: RateTable, target: string): Converter {
	const days = Object.keys(table.days).sort();
	const perBase = (currency: string, day: string) =>
		currency === table.base ? 1 : table.days[day]?.[currency];
	return {
		target,
		convert(amount, from, date) {
			if (from === target) return amount;
			const day = dayOnOrBefore(days, date) ?? days[0];
			if (!day) return null;
			const fromRate = perBase(from, day);
			const toRate = perBase(target, day);
			if (!fromRate || !toRate) return null;
			const major = amount / 10 ** currencyExponent(from);
			return Math.round((major / fromRate) * toRate * 10 ** currencyExponent(target));
		},
	};
}

/** The newest day in a table, or null when it's empty. */
export function latestRateDay(table: RateTable): string | null {
	let latest: string | null = null;
	for (const day of Object.keys(table.days)) if (!latest || day > latest) latest = day;
	return latest;
}
