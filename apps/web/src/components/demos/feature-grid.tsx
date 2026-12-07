import { cn } from "@dawnstudio/ui/lib/utils";
import { transitions } from "@dawnstudio/ui/motion";
import {
	Archive,
	FileSpreadsheet,
	FileText,
	type LucideIcon,
	Percent,
	RotateCcw,
	ShieldCheck,
	Wallet,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { type Status, StatusBadge, UnitTag } from "../app/views";

/** Six things the app does, in cells that share hairlines, each with a small piece of the UI. */
export function FeatureGrid() {
	return (
		<div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
			<Cell
				icon={FileText}
				title="Branded PDF invoices"
				body="Templates, your colour, font and logo. A live preview updates as you type."
			>
				<MiniInvoice />
			</Cell>
			<Cell
				icon={Wallet}
				title="Payments that settle themselves"
				body="Record a payment and the status, balance and dashboard follow. Part payments too."
			>
				<StatusStack />
			</Cell>
			<Cell
				icon={FileSpreadsheet}
				title="Any currency, never mixed"
				body="Bill in EUR, USD, SEK or anything else. Totals stay separate per currency."
			>
				<Currencies />
			</Cell>
			<Cell
				icon={Percent}
				title="Tax summaries, by rate"
				body="Per-line taxes, reverse charge, and a summary ready for your return."
			>
				<TaxTable />
			</Cell>
			<Cell
				icon={Archive}
				title="Exports for your accountant"
				body="CSV for invoices, payments and clients, and every PDF in one zip."
			>
				<Files />
			</Cell>
			<Cell
				icon={ShieldCheck}
				title="Backed up, every day"
				body="Daily backups for two weeks and a copy before every update. Restore in a click."
			>
				<Backups />
			</Cell>
		</div>
	);
}

function Cell({
	icon: Icon,
	title,
	body,
	children,
}: {
	icon: LucideIcon;
	title: string;
	body: string;
	children: ReactNode;
}) {
	return (
		<div className="group flex flex-col bg-background">
			<div className="relative flex h-60 items-center justify-center overflow-hidden border-b bg-muted/30 px-6 dark:bg-card/40">
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(var(--border)_1px,transparent_1.2px)] [background-size:14px_14px]"
				/>
				<div className="relative w-full max-w-[17rem] transition-transform duration-500 group-hover:-translate-y-1">
					{children}
				</div>
			</div>
			<div className="flex flex-col gap-2 px-6 py-7 sm:px-8 sm:py-8">
				<h3 className="flex items-center gap-2 font-medium">
					<Icon className="size-4 text-brand-ink" />
					{title}
				</h3>
				<p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{body}</p>
			</div>
		</div>
	);
}

const card = "rounded-lg border bg-panel shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:shadow-none";

function MiniInvoice() {
	return (
		<div className="mx-auto w-48 rotate-[-2deg] rounded-md bg-white p-3.5 text-[#141710] shadow-xl ring-1 ring-black/5 transition-transform duration-500 group-hover:rotate-0">
			<div className="flex items-center justify-between">
				<span className="flex items-center gap-1.5 text-[9px] font-semibold">
					<span className="size-3.5 rounded-[3px] bg-primary" />
					Dawn Studio
				</span>
				<span className="font-mono text-[8px] text-[#696d63]">INV-0058</span>
			</div>
			<div className="mt-3 rounded-[4px] bg-[#141710] px-2 py-1.5 text-white">
				<p className="text-[6px] tracking-widest text-white/60 uppercase">Amount due</p>
				<p className="text-[11px] font-semibold tabular-nums">€12,140.00</p>
			</div>
			<div className="mt-2.5 flex flex-col gap-1.5">
				{[70, 54, 62].map((width) => (
					<div key={width} className="flex justify-between">
						<span className="h-1 rounded-full bg-[#e5e7e0]" style={{ width: `${width}%` }} />
						<span className="h-1 w-6 rounded-full bg-[#e5e7e0]" />
					</div>
				))}
			</div>
			<div className="mt-3 flex justify-end border-t border-[#e5e7e0] pt-1.5 text-[8px] font-semibold tabular-nums">
				Total €12,140.00
			</div>
		</div>
	);
}

function StatusStack() {
	const rows: [Status, string, string][] = [
		["paid", "Nordlys AS", "4,950.00"],
		["partial", "Kestrel Labs", "1,672.00"],
		["overdue", "Globex Corp.", "4,026.00"],
		["open", "Halden AB", "6,061.28"],
	];
	return (
		<div className={cn(card, "divide-y text-xs")}>
			{rows.map(([status, client, amount]) => (
				<div
					key={client}
					className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2"
				>
					<StatusBadge status={status} className="text-[11px]" />
					<span className="truncate">{client}</span>
					<span className="tabular-nums">{amount}</span>
				</div>
			))}
		</div>
	);
}

function Currencies() {
	const rows = [
		["Euro", "13,233.28", "EUR"],
		["US dollar", "4,026.00", "USD"],
		["Swedish krona", "48,000.00", "SEK"],
	];
	return (
		<div className={cn(card, "px-3 py-1")}>
			<p className="flex justify-between border-b py-1.5 text-[10px] text-muted-foreground">
				<span>Outstanding</span>
				<span>3 currencies</span>
			</p>
			{rows.map(([name, amount, code]) => (
				<div key={code} className="flex items-center justify-between py-1.5 text-xs">
					<span className="text-muted-foreground">{name}</span>
					<span className="flex items-center gap-1.5 tabular-nums">
						{amount}
						<UnitTag>{code}</UnitTag>
					</span>
				</div>
			))}
		</div>
	);
}

function TaxTable() {
	const reduced = useReducedMotion();
	const rows = [
		["25% VAT", "9,602.50", 1],
		["12% VAT", "1,140.00", 0.24],
		["Reverse charge", "0.00", 0.06],
	] as const;
	return (
		<div className={cn(card, "flex flex-col gap-2.5 px-3 py-3 text-xs")}>
			{rows.map(([rate, tax, share], index) => (
				<div key={rate} className="flex flex-col gap-1">
					<div className="flex justify-between">
						<span>{rate}</span>
						<span className="tabular-nums">{tax}</span>
					</div>
					<span className="h-1 overflow-hidden rounded-full bg-muted">
						<motion.span
							className="block h-full rounded-full bg-primary"
							initial={reduced ? false : { width: 0 }}
							whileInView={{ width: `${share * 100}%` }}
							viewport={{ once: true }}
							transition={{ ...transitions.smooth, delay: 0.2 + index * 0.08 }}
						/>
					</span>
				</div>
			))}
		</div>
	);
}

function Files() {
	const files = [
		["invoices-2026.zip", "48 PDFs · 3.1 MB"],
		["payments-2026.csv", "112 rows"],
		["clients.csv", "8 rows"],
	];
	return (
		<div className="flex flex-col gap-1.5">
			{files.map(([name, meta], index) => (
				<div
					key={name}
					className={cn(card, "flex items-center gap-2.5 px-3 py-2 text-xs")}
					style={{ marginLeft: index * 10 }}
				>
					<span className="flex size-6 items-center justify-center rounded-md bg-primary/15 text-brand-ink">
						{name.endsWith(".zip") ? (
							<Archive className="size-3.5" />
						) : (
							<FileSpreadsheet className="size-3.5" />
						)}
					</span>
					<span className="min-w-0 flex-1">
						<span className="block truncate font-mono text-[11px]">{name}</span>
						<span className="block text-[10px] text-muted-foreground">{meta}</span>
					</span>
				</div>
			))}
		</div>
	);
}

function Backups() {
	return (
		<div className={cn(card, "px-3 py-3 text-xs")}>
			<div className="flex justify-between text-[10px] text-muted-foreground">
				<span>Backups</span>
				<span>Last 14 days</span>
			</div>
			<div
				className="mt-3 grid gap-1"
				style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}
			>
				{Array.from({ length: 14 }, (_, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed list of days
						key={index}
						className={cn(
							"h-5 rounded-[3px] bg-primary",
							index === 13 ? "opacity-100" : "opacity-40",
						)}
					/>
				))}
			</div>
			<div className="mt-3 flex items-center justify-between border-t pt-2.5">
				<span className="text-muted-foreground">Today, 09:00</span>
				<span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]">
					<RotateCcw className="size-3" /> Restore
				</span>
			</div>
		</div>
	);
}
