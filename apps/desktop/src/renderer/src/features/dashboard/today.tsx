import type { ActivityEntry, DashboardReport, MoneyTotal } from "@dawnstudio/core";
import { cn } from "@dawnstudio/ui/lib/utils";
import {
	Ban,
	CircleCheck,
	FileText,
	Link2,
	type LucideIcon,
	Moon,
	RotateCcw,
	Send,
	Sun,
	Sunrise,
	Sunset,
	Wallet,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { formatAmount, formatMoneyTotal } from "../../lib/format";

/*
 * The words and small pieces of the dashboard: the greeting, today in a sentence, times like
 * "5 min ago", what each event says, and the date leaf.
 */

export const plural = (count: number, one: string, many = `${one}s`) =>
	`${count} ${count === 1 ? one : many}`;
export const money = (minor: number, currency: string) =>
	`${formatAmount(minor, currency)} ${currency}`;

/** The amount in one currency out of a total across currencies; 0 when it has none. */
export const amountIn = (total: MoneyTotal, currency: string) =>
	total.amounts.find((a) => a.currency === currency)?.amount ?? 0;

/** Re-renders every minute, so the greeting and "5 min ago" keep up with the clock. */
export function useNow() {
	const [now, setNow] = useState(() => new Date());
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), 60_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

export function partOfDay(hour: number): { greeting: string; icon: LucideIcon } {
	if (hour >= 5 && hour < 12) return { greeting: "Good morning", icon: Sunrise };
	if (hour >= 12 && hour < 17) return { greeting: "Good afternoon", icon: Sun };
	if (hour >= 17 && hour < 22) return { greeting: "Good evening", icon: Sunset };
	return { greeting: "Working late", icon: Moon };
}

export const longDate = new Intl.DateTimeFormat(undefined, {
	weekday: "long",
	day: "numeric",
	month: "long",
});

/** "2 invoices are overdue, 3 are due this week and 500.00 EUR came in today." */
export function Briefing({ report }: { report: DashboardReport }) {
	const { currency } = report;
	const strong = (text: string) => <strong className="font-medium text-foreground">{text}</strong>;
	const parts: ReactNode[] = [];
	if (report.overdue.count > 0) {
		parts.push(
			<>
				{strong(plural(report.overdue.count, "invoice"))}{" "}
				{report.overdue.count === 1 ? "is" : "are"} overdue
			</>,
		);
	}
	if (report.dueSoonTotal.count > 0) {
		const dueToday = report.dueSoon.filter((i) => i.dueDate === report.today).length;
		parts.push(
			dueToday > 0 && dueToday === report.dueSoonTotal.count ? (
				<>
					{strong(plural(dueToday, "invoice"))} {dueToday === 1 ? "is" : "are"} due today
				</>
			) : (
				<>
					{strong(plural(report.dueSoonTotal.count, "invoice"))}{" "}
					{report.dueSoonTotal.count === 1 ? "is" : "are"} due this week
				</>
			),
		);
	}
	if (report.receivedToday.amounts.length > 0) {
		parts.push(<>{strong(formatMoneyTotal(report.receivedToday, currency))} came in today</>);
	}
	if (report.draftCount > 0) {
		parts.push(
			<>
				{strong(plural(report.draftCount, "draft"))} {report.draftCount === 1 ? "is" : "are"}{" "}
				waiting
			</>,
		);
	}
	if (parts.length === 0) {
		return report.outstanding.count > 0 ? (
			<>
				Nothing needs you today. {strong(formatMoneyTotal(report.outstanding, currency))} is on its
				way, none of it late.
			</>
		) : (
			<>All caught up: nothing's late and nothing's waiting.</>
		);
	}
	return (
		<>
			{parts.map((part, index) => (
				// Built in a fixed order; position is identity.
				// biome-ignore lint/suspicious/noArrayIndexKey: see above
				<Fragment key={index}>
					{index === 0 ? null : index === parts.length - 1 ? " and " : ", "}
					{part}
				</Fragment>
			))}
			.
		</>
	);
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** "just now", "5 min ago", "3 hours ago", "yesterday", then a date. */
export function relativeTime(ms: number, now: number): string {
	const minutes = Math.round((now - ms) / 60_000);
	if (minutes < 1) return "just now";
	if (minutes < 60) return relative.format(-minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (hours < 24) return relative.format(-hours, "hour");
	const days = Math.round(hours / 24);
	if (days < 7) return relative.format(-days, "day");
	return shortDate.format(new Date(ms));
}

export const EVENT_LOOK: Partial<
	Record<ActivityEntry["type"], { icon: LucideIcon; tone: string }>
> = {
	issued: { icon: FileText, tone: "text-foreground/70" },
	payment: { icon: Wallet, tone: "text-success" },
	paid: { icon: CircleCheck, tone: "text-success" },
	paymentRemoved: { icon: RotateCcw, tone: "text-muted-foreground" },
	unpaid: { icon: RotateCcw, tone: "text-muted-foreground" },
	sent: { icon: Send, tone: "text-brand-ink" },
	voided: { icon: Ban, tone: "text-muted-foreground" },
	paymentLinkCreated: { icon: Link2, tone: "text-brand-ink" },
};

/** What happened, in a few words: "Payment received", "Reminder sent". */
export function eventTitle(entry: ActivityEntry): string {
	switch (entry.type) {
		case "issued":
			return `Issued ${entry.number ?? "invoice"}`;
		case "payment":
			return "Payment received";
		case "paid":
			return `${entry.number ?? "Invoice"} paid in full`;
		case "paymentRemoved":
			return "Payment removed";
		case "unpaid":
			return `Reopened ${entry.number ?? "invoice"}`;
		case "sent":
			return entry.payload.reminder ? "Reminder sent" : `Sent ${entry.number ?? "invoice"}`;
		case "voided":
			return `Voided ${entry.number ?? "invoice"}`;
		case "paymentLinkCreated":
			return "Payment link ready";
		default:
			return entry.number ?? "Invoice";
	}
}

/** The money an event moved, signed for payments; null when it didn't move any. */
export function eventAmount(entry: ActivityEntry): { text: string; tone?: string } | null {
	const amount = entry.payload.amount;
	if (typeof amount !== "number") return null;
	if (entry.type === "payment") {
		return { text: `+${money(amount, entry.currency)}`, tone: "text-success" };
	}
	if (entry.type === "paymentRemoved") return { text: `−${money(amount, entry.currency)}` };
	return { text: money(amount, entry.currency) };
}

const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const dayOfMonth = new Intl.DateTimeFormat(undefined, { day: "numeric", timeZone: "UTC" });

/** The date, stacked: "FRI / 21". Red when late, accented when it's today. */
export function DayLeaf({ date, tone }: { date: string; tone: "late" | "today" | "soon" }) {
	const day = new Date(`${date}T00:00:00Z`);
	const color =
		tone === "late"
			? "text-destructive"
			: tone === "today"
				? "text-brand-ink"
				: "text-muted-foreground";
	return (
		<span className="flex w-9 shrink-0 flex-col items-center gap-1 text-center leading-none">
			<span className={cn("text-[0.625rem] font-medium tracking-wide uppercase", color)}>
				{weekdayShort.format(day)}
			</span>
			<span className={cn("text-base font-semibold tabular-nums", tone !== "soon" && color)}>
				{dayOfMonth.format(day)}
			</span>
		</span>
	);
}
