import { type Conversion, fromMinor } from "@dawnstudio/core";
import { Button } from "@dawnstudio/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@dawnstudio/ui/components/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dawnstudio/ui/components/tooltip";
import { cn } from "@dawnstudio/ui/lib/utils";
import { ArrowLeftRight, ChevronDown, Coins, Info } from "lucide-react";
import type { ReactNode } from "react";
import { formatAmount, formatIsoDate } from "../../lib/format";

/** "12.5K" for 1250000 minor units of EUR: chart axes and other tight spots. */
export function formatCompact(minor: number, currency: string): string {
	return new Intl.NumberFormat(undefined, {
		notation: "compact",
		maximumFractionDigits: 1,
	}).format(Number(fromMinor(minor, currency)));
}

/**
 * Headline figures side by side with no cards: hairlines between them once they share a row.
 * Put `StatTile`s (or anything shaped like one) inside.
 */
export const STAT_STRIP =
	"grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 lg:gap-x-0 lg:divide-x [&>*]:lg:px-6 [&>*:first-child]:lg:pl-0 [&>*:last-child]:lg:pr-0";

/** A headline figure: label, value with its currency, and a quiet note underneath. */
export function StatTile({
	label,
	icon,
	value,
	currency,
	note,
	tone,
}: {
	label: string;
	icon?: ReactNode;
	value: number;
	currency: string;
	note?: ReactNode;
	tone?: "danger";
}) {
	return (
		<div className="flex min-w-0 flex-col gap-1">
			<div className="flex items-center gap-1.5 text-sm text-muted-foreground [&_svg]:size-3.5">
				{icon}
				{label}
			</div>
			<div className="flex items-baseline gap-1.5">
				<span
					className={cn(
						"truncate text-2xl font-semibold tracking-tight tabular-nums",
						tone === "danger" && value > 0 && "text-destructive",
					)}
				>
					{formatAmount(value, currency)}
				</span>
				<span className="font-mono text-xs text-muted-foreground uppercase">{currency}</span>
			</div>
			{note ? <div className="truncate text-xs text-muted-foreground">{note}</div> : null}
		</div>
	);
}

/**
 * Picks the currency a report is in; hidden while there's only one choice. With `all`, the
 * first choice is every currency converted into that one (value "").
 */
export function CurrencyMenu({
	currency,
	currencies,
	all,
	onChange,
}: {
	/** The one shown, or "" for all of them converted. */
	currency: string;
	currencies: string[];
	all?: string;
	onChange: (currency: string) => void;
}) {
	if (currencies.length + (all ? 1 : 0) < 2) return null;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="ghost" size="sm" className="font-normal">
					<Coins />
					{currency === "" && all ? `All in ${all}` : currency}
					<ChevronDown className="text-muted-foreground" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-40">
				<DropdownMenuRadioGroup value={currency} onValueChange={onChange}>
					{all ? (
						<>
							<DropdownMenuRadioItem value="">All currencies in {all}</DropdownMenuRadioItem>
							<DropdownMenuSeparator />
						</>
					) : null}
					{currencies.map((code) => (
						<DropdownMenuRadioItem key={code} value={code}>
							{code}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * Under converted figures: which currency, whose rates and how fresh, and which day's rate each
 * kind of amount uses. Names any currency that couldn't be converted.
 */
export function ConversionNote({
	conversion,
	unconverted = [],
	className,
}: {
	conversion: Conversion;
	/** Left out of the totals (reports) rather than shown apart (dashboard). */
	unconverted?: string[];
	className?: string;
}) {
	return (
		<p className={cn("flex items-center gap-1.5 px-1 text-xs text-muted-foreground", className)}>
			<ArrowLeftRight className="size-3.5 shrink-0" />
			<span>
				Other currencies converted to {conversion.currency} at {conversion.source} rates, latest{" "}
				{formatIsoDate(conversion.asOf)}.
				{unconverted.length > 0 ? ` Leaves out ${unconverted.join(", ")}: no published rate.` : ""}
			</span>
			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						aria-label="How amounts are converted"
						className="rounded text-muted-foreground/70 hover:text-foreground"
					>
						<Info className="size-3.5" />
					</button>
				</TooltipTrigger>
				<TooltipContent className="max-w-64">
					Payments use the rate of the day they arrived, invoices the rate of their issue date, and
					open balances today's rate. Each invoice itself stays in its own currency.
				</TooltipContent>
			</Tooltip>
		</p>
	);
}
