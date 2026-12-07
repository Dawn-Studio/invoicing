import { cn } from "@dawnstudio/ui/lib/utils";
import { transitions } from "@dawnstudio/ui/motion";
import {
	Calendar,
	ChevronDown,
	Circle,
	CircleAlert,
	CircleCheck,
	CircleDashed,
	CircleDot,
	type LucideIcon,
	Search,
	Users,
	Wallet,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/* Sample data: one small studio's year. */

export type Status = "draft" | "open" | "partial" | "overdue" | "paid";

export const STATUS: Record<Status, { label: string; icon: LucideIcon; tone: string }> = {
	draft: { label: "Draft", icon: CircleDashed, tone: "text-muted-foreground" },
	open: { label: "Open", icon: Circle, tone: "text-brand-ink" },
	partial: { label: "Partly paid", icon: CircleDot, tone: "text-warning" },
	overdue: { label: "Overdue", icon: CircleAlert, tone: "text-destructive" },
	paid: { label: "Paid", icon: CircleCheck, tone: "text-success" },
};

const INVOICES: {
	number: string;
	client: string;
	date: string;
	amount: string;
	currency: string;
	status: Status;
}[] = [
	{
		number: "Draft",
		client: "Nordlys AS",
		date: "Dec 1, 2026",
		amount: "12,140.00",
		currency: "EUR",
		status: "draft",
	},
	{
		number: "INV-2026-0058",
		client: "Halden Studio AB",
		date: "Due in 9 days",
		amount: "6,061.28",
		currency: "EUR",
		status: "open",
	},
	{
		number: "INV-2026-0057",
		client: "Globex Corporation",
		date: "24 days overdue",
		amount: "4,026.00",
		currency: "USD",
		status: "overdue",
	},
	{
		number: "INV-2026-0056",
		client: "Kestrel Labs",
		date: "€1,500 of €3,172",
		amount: "3,172.00",
		currency: "EUR",
		status: "partial",
	},
	{
		number: "INV-2026-0055",
		client: "Nordlys AS",
		date: "Nov 18, 2026",
		amount: "4,950.00",
		currency: "EUR",
		status: "paid",
	},
	{
		number: "INV-2026-0054",
		client: "Globex Corporation",
		date: "Nov 2, 2026",
		amount: "8,200.00",
		currency: "USD",
		status: "paid",
	},
	{
		number: "INV-2026-0053",
		client: "Fjord & Co",
		date: "Oct 15, 2026",
		amount: "3,450.00",
		currency: "GBP",
		status: "paid",
	},
	{
		number: "INV-2026-0052",
		client: "Halden Studio AB",
		date: "Oct 2, 2026",
		amount: "48,000.00",
		currency: "SEK",
		status: "paid",
	},
	{
		number: "INV-2026-0051",
		client: "Acme Ventures",
		date: "Sep 19, 2026",
		amount: "2,400.00",
		currency: "EUR",
		status: "paid",
	},
	{
		number: "INV-2026-0050",
		client: "Kestrel Labs",
		date: "Sep 2, 2026",
		amount: "1,450.00",
		currency: "EUR",
		status: "paid",
	},
];

const MONTHS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
const RECEIVED = [2100, 3400, 2300, 4100, 3100, 6400, 4800, 1500, 5200, 8100, 6900, 9221];

/* Pieces shared with the app (packages/ui Panel, Amount; the app's StatusBadge). */

export function UnitTag({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<span
			className={cn(
				"rounded-[5px] border bg-muted/40 px-1.5 py-px font-mono text-[10px] text-muted-foreground uppercase",
				className,
			)}
		>
			{children}
		</span>
	);
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
	const { label, icon: Icon, tone } = STATUS[status];
	return (
		<span className={cn("inline-flex items-center gap-1.5 text-xs", className)}>
			<Icon className={cn("size-3.5 shrink-0", tone)} />
			<span className={status === "overdue" ? "text-destructive" : "text-muted-foreground"}>
				{label}
			</span>
		</span>
	);
}

function PanelTitle({ title, label }: { title: string; label?: string }) {
	return (
		<div className="flex min-h-7 items-center justify-between px-1">
			<h4 className="text-[0.9375rem] font-medium">{title}</h4>
			{label ? <span className="text-xs text-muted-foreground">{label}</span> : null}
		</div>
	);
}

function Kpi({
	icon: Icon,
	tone,
	label,
	value,
	note,
}: {
	icon: LucideIcon;
	tone: string;
	label: string;
	value: string;
	note?: string;
}) {
	return (
		<div className="rounded-lg border bg-panel px-4 py-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:shadow-none">
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Icon className={cn("size-3.5", tone)} />
				{label}
			</p>
			<p className="mt-1.5 flex items-baseline gap-1.5">
				<span className="text-xl font-medium tracking-tight tabular-nums">{value}</span>
				<span className="text-[10px] text-muted-foreground">EUR</span>
			</p>
			{note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
		</div>
	);
}

function Screen({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<div className={cn("mx-auto flex max-w-4xl flex-col gap-5 p-4 sm:p-6", className)}>
			{children}
		</div>
	);
}

/* The four screens. */

export function DashboardView() {
	const reduced = useReducedMotion();
	const max = 10000;
	return (
		<Screen>
			<div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
				<Kpi
					icon={Circle}
					tone="text-brand-ink"
					label="Outstanding"
					value="13,233.28"
					note="3 invoices"
				/>
				<Kpi
					icon={CircleAlert}
					tone="text-destructive"
					label="Overdue"
					value="3,712.40"
					note="1 invoice"
				/>
				<Kpi
					icon={Wallet}
					tone="text-muted-foreground"
					label="Received this month"
					value="9,221.28"
				/>
				<Kpi icon={CircleCheck} tone="text-success" label="Received in 2026" value="57,121.28" />
			</div>
			<div className="flex flex-col gap-2">
				<PanelTitle title="Received per month" label="Last 12 months" />
				<div className="rounded-lg border bg-panel px-4 pt-4 pb-2">
					<div className="flex">
						<div className="flex h-36 flex-col justify-between pr-3 text-right text-[10px] text-muted-foreground tabular-nums">
							<span>10K</span>
							<span>5K</span>
							<span>0</span>
						</div>
						<div className="relative grid h-36 flex-1 grid-cols-12 items-end gap-2 sm:gap-3">
							{[0, 0.5, 1].map((line) => (
								<span
									key={line}
									aria-hidden="true"
									className="absolute inset-x-0 border-t border-border/70"
									style={{ bottom: `${line * 100}%` }}
								/>
							))}
							{RECEIVED.map((value, index) => (
								<motion.span
									key={MONTHS[index]}
									className="relative mx-auto w-full max-w-6 rounded-t-[3px] bg-primary"
									initial={reduced ? false : { height: 0 }}
									animate={{ height: `${(value / max) * 100}%` }}
									transition={{ ...transitions.smooth, delay: 0.4 + index * 0.035 }}
								/>
							))}
						</div>
					</div>
					<div className="mt-1.5 ml-8 grid grid-cols-12 gap-2 text-center text-[10px] text-muted-foreground sm:gap-3">
						{MONTHS.map((month, index) => (
							<span key={month} className={cn(index === 11 && "font-medium text-foreground")}>
								{month}
							</span>
						))}
					</div>
				</div>
			</div>
			<div className="flex flex-col gap-2">
				<PanelTitle title="Overdue" />
				<div className="rounded-lg border bg-panel p-1.5">
					<div className="flex items-center gap-3 rounded-md px-2.5 py-2 text-sm">
						<CircleAlert className="size-3.5 shrink-0 text-destructive" />
						<span className="w-28 shrink-0 font-mono text-xs">INV-2026-0057</span>
						<span className="min-w-0 flex-1 truncate">Globex Corporation</span>
						<span className="hidden shrink-0 text-xs text-destructive sm:block">
							24 days overdue
						</span>
						<span className="w-20 shrink-0 text-right tabular-nums">4,026.00</span>
						<UnitTag>USD</UnitTag>
					</div>
				</div>
			</div>
		</Screen>
	);
}

export function InvoicesView() {
	const tabs = [
		["All", 16],
		["Drafts", 1],
		["Open", 2],
		["Overdue", 1],
		["Paid", 12],
	] as const;
	return (
		<Screen className="gap-3">
			<div className="flex gap-1 text-sm">
				{tabs.map(([tab, count], index) => (
					<span
						key={tab}
						className={cn(
							"rounded-md px-2 py-1 text-muted-foreground",
							index === 0 && "bg-accent font-medium text-foreground",
						)}
					>
						{tab} <span className="ml-0.5 text-xs text-muted-foreground tabular-nums">{count}</span>
					</span>
				))}
			</div>
			<div className="flex gap-2">
				<span className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border px-2.5 text-xs text-muted-foreground">
					<Search className="size-3.5 shrink-0" />
					<span className="truncate">Search number, client or line items</span>
					<kbd className="ml-auto rounded border px-1 font-sans text-[10px]">/</kbd>
				</span>
				<FilterChip icon={Users}>Client</FilterChip>
				<FilterChip icon={Calendar} className="hidden sm:flex">
					Period
				</FilterChip>
			</div>
			<div className="overflow-hidden rounded-lg border bg-panel">
				<div className="flex justify-between border-b px-4 py-2 text-xs text-muted-foreground">
					<span>16 invoices</span>
					<span className="tabular-nums">Outstanding 13,233.28 EUR · 4,026.00 USD</span>
				</div>
				<ul className="divide-y">
					{INVOICES.map((invoice) => (
						<li
							key={invoice.number + invoice.client}
							className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-sm sm:grid-cols-[6.5rem_8.5rem_minmax(0,1fr)_auto_auto]"
						>
							<StatusBadge status={invoice.status} />
							<span
								className={cn(
									"hidden truncate text-xs sm:block",
									invoice.status === "draft" ? "text-muted-foreground" : "font-mono",
								)}
							>
								{invoice.number}
							</span>
							<span className="truncate">{invoice.client}</span>
							<span
								className={cn(
									"hidden text-right text-xs text-muted-foreground tabular-nums sm:block",
									invoice.status === "overdue" && "text-destructive",
								)}
							>
								{invoice.date}
							</span>
							<span className="flex items-center justify-end gap-2 tabular-nums">
								{invoice.amount}
								<UnitTag>{invoice.currency}</UnitTag>
							</span>
						</li>
					))}
				</ul>
			</div>
		</Screen>
	);
}

function FilterChip({
	icon: Icon,
	children,
	className,
}: {
	icon: LucideIcon;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs",
				className,
			)}
		>
			<Icon className="size-3.5 text-muted-foreground" />
			{children}
			<ChevronDown className="size-3 text-muted-foreground" />
		</span>
	);
}

const CLIENTS = [
	{
		name: "Nordlys AS",
		email: "billing@nordlys.no",
		invoices: 9,
		billed: "52,610.00",
		currency: "EUR",
		owed: "12,140.00",
	},
	{
		name: "Halden Studio AB",
		email: "ekonomi@halden.se",
		invoices: 7,
		billed: "41,872.56",
		currency: "EUR",
		owed: "6,061.28",
	},
	{
		name: "Globex Corporation",
		email: "ap@globex.com",
		invoices: 8,
		billed: "31,961.00",
		currency: "USD",
		owed: "4,026.00",
	},
	{
		name: "Kestrel Labs",
		email: "hello@kestrel.dev",
		invoices: 4,
		billed: "7,622.00",
		currency: "EUR",
		owed: "1,672.00",
	},
	{
		name: "Fjord & Co",
		email: "accounts@fjord.co.uk",
		invoices: 3,
		billed: "9,850.00",
		currency: "GBP",
		owed: "—",
	},
	{
		name: "Acme Ventures",
		email: "finance@acme.vc",
		invoices: 2,
		billed: "4,800.00",
		currency: "EUR",
		owed: "—",
	},
];

const AVATAR_TONES = ["#8b5cf6", "#0ea5e9", "#f97316", "#10b981", "#ec4899", "#64748b"];

export function ClientsView() {
	return (
		<Screen className="gap-3">
			<div className="flex gap-1 text-sm">
				<span className="rounded-md bg-accent px-2 py-1 font-medium">
					Active <span className="ml-0.5 text-xs text-muted-foreground">6</span>
				</span>
				<span className="rounded-md px-2 py-1 text-muted-foreground">
					Archived <span className="ml-0.5 text-xs">2</span>
				</span>
			</div>
			<div className="overflow-hidden rounded-lg border bg-panel">
				<div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b px-4 py-2 text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_4rem_8rem_7rem]">
					<span>Name</span>
					<span className="hidden text-right sm:block">Invoices</span>
					<span className="hidden text-right sm:block">Billed</span>
					<span className="text-right">Outstanding</span>
				</div>
				<ul className="divide-y">
					{CLIENTS.map((client, index) => (
						<li
							key={client.name}
							className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_4rem_8rem_7rem]"
						>
							<span className="flex min-w-0 items-center gap-2.5">
								<span
									className="flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
									style={{ background: AVATAR_TONES[index] }}
								>
									{client.name[0]}
								</span>
								<span className="min-w-0">
									<span className="block truncate">{client.name}</span>
									<span className="block truncate text-xs text-muted-foreground">
										{client.email}
									</span>
								</span>
							</span>
							<span className="hidden text-right text-muted-foreground tabular-nums sm:block">
								{client.invoices}
							</span>
							<span className="hidden items-center justify-end gap-1.5 tabular-nums sm:flex">
								{client.billed} <UnitTag>{client.currency}</UnitTag>
							</span>
							<span
								className={cn(
									"text-right tabular-nums",
									client.owed === "—" && "text-muted-foreground",
								)}
							>
								{client.owed}
							</span>
						</li>
					))}
				</ul>
			</div>
		</Screen>
	);
}

export function ReportsView() {
	const reduced = useReducedMotion();
	const byClient = [
		["Nordlys AS", 52610],
		["Halden Studio AB", 41873],
		["Kestrel Labs", 7622],
		["Acme Ventures", 4800],
	] as const;
	const taxes = [
		["25% VAT", "38,410.00", "9,602.50"],
		["Reverse charge", "29,872.56", "0.00"],
		["0%", "4,800.00", "0.00"],
	];
	return (
		<Screen>
			<div className="flex flex-wrap gap-2 text-xs">
				<span className="flex h-7 items-center gap-1.5 rounded-md border px-2.5">
					<Calendar className="size-3.5 text-muted-foreground" /> This year
				</span>
				<span className="flex h-7 items-center rounded-md border px-2.5">EUR</span>
				<span className="ml-auto flex h-7 items-center rounded-md border px-2.5">Export CSV</span>
			</div>
			<div className="flex flex-col gap-2">
				<PanelTitle title="Revenue by client" label="Jan 1 – Dec 1, 2026" />
				<div className="flex flex-col gap-3 rounded-lg border bg-panel px-4 py-4">
					{byClient.map(([name, value], index) => (
						<div
							key={name}
							className="grid grid-cols-[8rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm"
						>
							<span className="truncate">{name}</span>
							<span className="h-2 overflow-hidden rounded-full bg-muted">
								<motion.span
									className="block h-full rounded-full bg-primary"
									initial={reduced ? false : { width: 0 }}
									animate={{ width: `${(value / 52610) * 100}%` }}
									transition={{ ...transitions.smooth, delay: 0.3 + index * 0.06 }}
								/>
							</span>
							<span className="text-right tabular-nums">{value.toLocaleString("en")}</span>
						</div>
					))}
				</div>
			</div>
			<div className="flex flex-col gap-2">
				<PanelTitle title="Tax summary" label="EUR" />
				<div className="overflow-hidden rounded-lg border bg-panel text-sm">
					<div className="grid grid-cols-3 border-b px-4 py-2 text-xs text-muted-foreground">
						<span>Rate</span>
						<span className="text-right">Net</span>
						<span className="text-right">Tax</span>
					</div>
					{taxes.map(([rate, net, tax]) => (
						<div key={rate} className="grid grid-cols-3 border-b px-4 py-2 last:border-0">
							<span>{rate}</span>
							<span className="text-right tabular-nums">{net}</span>
							<span className="text-right tabular-nums">{tax}</span>
						</div>
					))}
				</div>
			</div>
		</Screen>
	);
}
