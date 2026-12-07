import { currencyExponent, type MonthTotals } from "@dawnstudio/core";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dawnstudio/ui/components/tooltip";
import { cn } from "@dawnstudio/ui/lib/utils";
import { formatAmount } from "../../lib/format";
import { formatCompact } from "../reports/report-parts";

const monthShort = new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat(undefined, {
	month: "long",
	year: "numeric",
	timeZone: "UTC",
});
const monthDate = (month: string) => new Date(`${month}-01T00:00:00Z`);

/** Rounds up to 1, 2, 2.5 or 5 × 10ⁿ so axis ticks land on clean numbers. */
function niceMax(value: number): number {
	if (value <= 0) return 1;
	const power = 10 ** Math.floor(Math.log10(value));
	const step = [1, 2, 2.5, 5, 10].find((s) => s * power >= value) ?? 10;
	return step * power;
}

const TICKS = 4;

/**
 * Twelve months as columns: what was invoiced in grey, with what was received over it in the
 * accent. The current month is picked out; hovering any month shows both amounts.
 */
export function RevenueChart({ months, currency }: { months: MonthTotals[]; currency: string }) {
	const unit = 10 ** currencyExponent(currency);
	// Scale in whole currency units so the ticks are round numbers people recognise.
	const peak = Math.max(...months.map((m) => Math.max(m.invoiced, m.received)));
	const max = niceMax(peak / unit) * unit;
	const ticks = Array.from({ length: TICKS + 1 }, (_, i) => (max / TICKS) * (TICKS - i));
	const empty = peak === 0;

	return (
		<figure
			className="flex flex-col gap-3"
			aria-label={`Invoiced and received per month in ${currency}`}
		>
			<div className="flex h-60 gap-3">
				<div className="flex w-10 shrink-0 flex-col justify-between text-right text-[0.6875rem] text-muted-foreground tabular-nums">
					{ticks.map((tick) => (
						<span key={tick} className="-my-1.5 leading-3">
							{empty && tick > 0 ? "" : formatCompact(tick, currency)}
						</span>
					))}
				</div>
				<div className="relative flex-1">
					{ticks.map((tick, i) => (
						<div
							key={tick}
							className={cn(
								"absolute inset-x-0 border-t",
								i === TICKS ? "border-border" : "border-dashed border-border/70",
							)}
							style={{ top: `${(i / TICKS) * 100}%` }}
						/>
					))}
					<div className="absolute inset-0 flex">
						{months.map((month, i) => (
							<Column
								key={month.month}
								month={month}
								max={max}
								currency={currency}
								current={i === months.length - 1}
							/>
						))}
					</div>
					{empty ? (
						<div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
							Nothing invoiced in the last 12 months
						</div>
					) : null}
				</div>
			</div>
			<div className="flex gap-3 pl-[3.25rem] text-[0.6875rem] text-muted-foreground">
				{months.map((month, i) => (
					<span
						key={month.month}
						className={cn(
							"flex-1 text-center",
							i === months.length - 1 && "font-medium text-foreground",
						)}
					>
						{monthShort.format(monthDate(month.month))}
					</span>
				))}
			</div>
		</figure>
	);
}

/** The chart's key, for the card header. */
export function RevenueLegend() {
	return (
		<div className="flex items-center gap-3 text-xs text-muted-foreground">
			<span className="flex items-center gap-1.5">
				<span className="size-2 rounded-[2px] bg-foreground/[0.07]" />
				Invoiced
			</span>
			<span className="flex items-center gap-1.5">
				<span className="size-2 rounded-[2px] bg-brand-ink" />
				Received
			</span>
		</div>
	);
}

function Column({
	month,
	max,
	currency,
	current,
}: {
	month: MonthTotals;
	max: number;
	currency: string;
	current: boolean;
}) {
	const height = (value: number) => (value > 0 ? `max(${(value / max) * 100}%, 3px)` : 0);
	return (
		<Tooltip delayDuration={0}>
			<TooltipTrigger asChild>
				<button
					type="button"
					className="group relative flex h-full flex-1 cursor-default items-end justify-center px-1.5 outline-none"
					aria-label={`${monthLong.format(monthDate(month.month))}: invoiced ${formatAmount(month.invoiced, currency)}, received ${formatAmount(month.received, currency)} ${currency}`}
				>
					<span className="relative flex h-full w-full max-w-10 items-end">
						<span
							className="absolute inset-x-0 bottom-0 rounded-[5px] bg-foreground/[0.07] transition-colors group-hover:bg-foreground/[0.11]"
							style={{ height: height(month.invoiced) }}
						/>
						<span
							className={cn(
								"absolute inset-x-0 bottom-0 rounded-[5px] bg-brand-ink transition-opacity group-focus-visible:ring-2 group-focus-visible:ring-ring",
								current ? "opacity-100" : "opacity-70 group-hover:opacity-100",
							)}
							style={{ height: height(month.received) }}
						/>
					</span>
				</button>
			</TooltipTrigger>
			<TooltipContent side="top" className="flex min-w-48 flex-col gap-1.5 py-2">
				<span className="font-medium">{monthLong.format(monthDate(month.month))}</span>
				<span className="flex items-center justify-between gap-4">
					<span className="flex items-center gap-1.5 opacity-80">
						<span className="size-2 rounded-[2px] bg-current opacity-40" />
						Invoiced
					</span>
					<span className="tabular-nums">
						{formatAmount(month.invoiced, currency)} {currency}
					</span>
				</span>
				<span className="flex items-center justify-between gap-4">
					<span className="flex items-center gap-1.5 opacity-80">
						<span className="size-2 rounded-[2px] bg-brand-ink" />
						Received
					</span>
					<span className="tabular-nums">
						{formatAmount(month.received, currency)} {currency}
					</span>
				</span>
			</TooltipContent>
		</Tooltip>
	);
}
