import type { DashboardReport, InvoiceSummary, MoneyTotal } from "@dawnstudio/core";
import { Button } from "@dawnstudio/ui/components/button";
import { Skeleton } from "@dawnstudio/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dawnstudio/ui/components/tooltip";
import { cn } from "@dawnstudio/ui/lib/utils";
import {
	ArrowRight,
	Circle,
	CircleAlert,
	CircleCheck,
	CircleDot,
	PenLine,
	Plus,
	Sparkles,
	SquarePen,
	TrendingDown,
	TrendingUp,
	UserPlus,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Page, PageSection } from "../../components/page";
import { LoadError } from "../../components/states";
import { assistantPanel, useAssistantStatus } from "../../lib/assistant";
import { formatAmount } from "../../lib/format";
import {
	useClients,
	useDashboardReport,
	useInvoices,
	usePaymentAccounts,
	usePeriodReport,
} from "../../lib/queries";
import { dueText } from "../invoices/invoice-row";
import { useStartInvoice } from "../invoices/use-start-invoice";
import { ConversionNote } from "../reports/report-parts";
import { colorFor, initialsOf } from "../workspaces/workspace-avatar";
import { RevenueChart, RevenueLegend } from "./revenue-chart";
import {
	amountIn,
	Briefing,
	DayLeaf,
	EVENT_LOOK,
	eventAmount,
	eventTitle,
	longDate,
	money,
	partOfDay,
	plural,
	relativeTime,
	useNow,
} from "./today";

/**
 * The business at a glance, as a grid of cards on a grey ground: the year's figures and chart
 * with today beside them, then what needs doing, what happened, and where the money is.
 * Totals are converted into the workspace's currency when rates allow (any currency without
 * one is listed apart); lists show each invoice in its own currency.
 */
export function DashboardPage() {
	const { data: report, error, refetch } = useDashboardReport();
	const empty = report && report.currencies.length === 0 && report.draftCount === 0;

	return (
		<Page
			title="Dashboard"
			canvas
			className="grid max-w-[1400px] grid-cols-1 gap-3 px-5 pt-5 lg:grid-cols-3"
		>
			{error ? (
				<PageSection className="lg:col-span-3">
					<LoadError error={error} retry={() => void refetch()} />
				</PageSection>
			) : !report ? (
				<>
					<Skeleton className="h-96 rounded-xl lg:col-span-2" />
					<Skeleton className="h-96 rounded-xl" />
				</>
			) : empty ? (
				<>
					<GettingStarted />
					<TodayCard report={undefined} />
				</>
			) : (
				<>
					<OverviewCard report={report} />
					<TodayCard report={report} />
					<div className="grid grid-cols-1 gap-3 md:grid-cols-6 lg:col-span-2">
						<OverdueCard report={report} />
						<DraftsCard report={report} />
						<DueSoonCard report={report} />
						<TopClientsCard today={report.today} />
						<OwedCard report={report} />
					</div>
					<ActivityCard report={report} />
				</>
			)}
		</Page>
	);
}

/** A white card on the grey ground, with a title row. */
function Card({
	title,
	aside,
	children,
	className,
}: {
	title?: ReactNode;
	aside?: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	return (
		<PageSection
			className={cn(
				"flex min-w-0 flex-col rounded-xl border border-border/60 bg-panel p-5",
				className,
			)}
		>
			{title ? (
				<div className="mb-4 flex min-h-6 items-center justify-between gap-3">
					<h2 className="text-[0.9375rem] font-medium tracking-[-0.01em]">{title}</h2>
					{aside}
				</div>
			) : null}
			{children}
		</PageSection>
	);
}

/** A quiet link at the foot of a card: "Open invoice →". */
function CardLink({ to, children }: { to: string; children: ReactNode }) {
	return (
		<Link
			to={to}
			className="group inline-flex items-center gap-1 text-sm font-medium text-foreground hover:text-brand-ink"
		>
			{children}
			<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
		</Link>
	);
}

function CardEmpty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-6 text-center">
			<span className="icon-chip mb-1 size-8 rounded-lg">{icon}</span>
			<p className="text-sm font-medium">{title}</p>
			<p className="max-w-60 text-sm text-pretty text-muted-foreground">{text}</p>
		</div>
	);
}

// ── Overview ────────────────────────────────────────────────────────────────

const monthYear = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

/** The headline figures in a row, and twelve months of invoiced against received. */
function OverviewCard({ report }: { report: DashboardReport }) {
	const [picked, setPicked] = useState<string | null>(null);
	const shown = report.months.find((m) => m.currency === picked) ?? report.months[0];
	const year = report.today.slice(0, 4);
	return (
		<Card
			title="Overview"
			aside={
				<span className="text-xs text-muted-foreground">As of {monthYear.format(new Date())}</span>
			}
			className="lg:col-span-2"
		>
			<div className="grid grid-cols-2 gap-y-4 sm:grid-cols-4 sm:divide-x">
				<Figure
					label="Outstanding"
					icon={<Circle className="text-brand-ink" />}
					total={report.outstanding}
					fallback={report.currency}
					note={
						report.outstanding.count > 0
							? plural(report.outstanding.count, "open invoice")
							: "Nothing to collect"
					}
				/>
				<Figure
					label="Overdue"
					icon={<CircleAlert className="text-destructive" />}
					total={report.overdue}
					fallback={report.currency}
					danger
					note={report.overdue.count > 0 ? plural(report.overdue.count, "invoice") : "All on time"}
				/>
				<Figure
					label="This month"
					icon={<TrendingUp className="text-success" />}
					total={report.receivedThisMonth}
					fallback={report.currency}
					note={<MonthChange report={report} />}
				/>
				<Figure
					label={`Received in ${year}`}
					icon={<CircleCheck className="text-success" />}
					total={report.receivedThisYear}
					fallback={report.currency}
					note={`${plural(report.invoicedThisYear.count, "invoice")} issued`}
				/>
			</div>

			{shown ? (
				<div className="mt-7 flex flex-col gap-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<RevenueLegend />
						{report.months.length > 1 ? (
							<fieldset className="flex items-center gap-0.5">
								<legend className="sr-only">Currency</legend>
								{report.months.map(({ currency }) => (
									<button
										key={currency}
										type="button"
										aria-pressed={currency === shown.currency}
										onClick={() => setPicked(currency)}
										className={cn(
											"h-6 rounded-md px-2 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground",
											currency === shown.currency && "bg-accent text-foreground",
										)}
									>
										{currency}
									</button>
								))}
							</fieldset>
						) : (
							<span className="font-mono text-xs text-muted-foreground">{shown.currency}</span>
						)}
					</div>
					<RevenueChart months={shown.months} currency={shown.currency} />
				</div>
			) : null}

			{report.conversion ? (
				<ConversionNote conversion={report.conversion} className="mt-4 px-0" />
			) : null}
		</Card>
	);
}

/** A figure across currencies: the main one large, any others named in a "+1" hint. */
function Figure({
	label,
	icon,
	total,
	fallback,
	note,
	danger,
}: {
	label: string;
	icon: ReactNode;
	total: MoneyTotal;
	fallback: string;
	note?: ReactNode;
	danger?: boolean;
}) {
	const [first = { currency: fallback, amount: 0 }, ...rest] = total.amounts;
	return (
		<div className="flex min-w-0 flex-col gap-1 sm:px-5 sm:first:pl-0 sm:last:pr-0">
			<span className="flex items-center gap-1.5 text-xs text-muted-foreground [&_svg]:size-3.5">
				{icon}
				{label}
			</span>
			<span className="flex items-baseline gap-1.5">
				<span
					className={cn(
						"truncate text-[1.375rem] font-semibold tracking-tight tabular-nums",
						danger && total.amounts.length > 0 && "text-destructive",
					)}
				>
					{formatAmount(first.amount, first.currency)}
				</span>
				<span className="font-mono text-[0.6875rem] text-muted-foreground">{first.currency}</span>
				{rest.length > 0 ? (
					<Tooltip>
						<TooltipTrigger asChild>
							<span className="cursor-default rounded bg-muted px-1 text-[0.6875rem] text-muted-foreground">
								+{rest.length}
							</span>
						</TooltipTrigger>
						<TooltipContent className="flex flex-col gap-0.5 tabular-nums">
							{rest.map(({ currency, amount }) => (
								<span key={currency}>{money(amount, currency)}</span>
							))}
						</TooltipContent>
					</Tooltip>
				) : null}
			</span>
			{note ? <span className="truncate text-xs text-muted-foreground">{note}</span> : null}
		</div>
	);
}

const monthName = new Intl.DateTimeFormat(undefined, { month: "long", timeZone: "UTC" });

/** "+24% on November": this month's payments so far against last month's. */
function MonthChange({ report }: { report: DashboardReport }) {
	const current = report.receivedThisMonth.amounts[0];
	if (!current) return "Nothing received yet";
	const previous = report.receivedLastMonth.amounts.find((a) => a.currency === current.currency);
	if (!previous) return "More than last month";
	const change = Math.round(((current.amount - previous.amount) / previous.amount) * 100);
	const date = new Date(`${report.today.slice(0, 7)}-01T00:00:00Z`);
	date.setUTCMonth(date.getUTCMonth() - 1);
	const Icon = change >= 0 ? TrendingUp : TrendingDown;
	return (
		<span className="inline-flex items-center gap-1">
			<Icon className={cn("size-3.5", change >= 0 ? "text-success" : "text-muted-foreground")} />
			<span className={cn("tabular-nums", change >= 0 && "text-success")}>
				{change >= 0 ? "+" : "−"}
				{Math.abs(change)}%
			</span>
			on {monthName.format(date)}
		</span>
	);
}

// ── Today ───────────────────────────────────────────────────────────────────

/** The greeting and today in a sentence, the main actions, and a client to bill in one click. */
function TodayCard({ report }: { report: DashboardReport | undefined }) {
	const now = useNow();
	const { greeting, icon: Icon } = partOfDay(now.getHours());
	const start = useStartInvoice();
	const navigate = useNavigate();
	const { data: assistant } = useAssistantStatus();

	return (
		<Card>
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Icon className="size-3.5 text-brand-ink" />
				{longDate.format(now)}
			</p>
			<h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em]">{greeting}</h2>
			<p className="mt-1.5 text-sm/relaxed text-pretty text-muted-foreground">
				{report ? <Briefing report={report} /> : "Let's get your first invoice out."}
			</p>

			<div className="mt-5 grid grid-cols-2 gap-2">
				<Button disabled={start.isPending} onClick={() => void start.run()}>
					<SquarePen />
					New invoice
				</Button>
				<Button variant="secondary" onClick={() => navigate("/clients/new")}>
					<UserPlus />
					New client
				</Button>
				{assistant?.enabled ? (
					<Button
						variant="secondary"
						className="col-span-2"
						onClick={() =>
							assistantPanel.send({
								text: "What should I focus on today? Look at what's overdue, due soon and still in draft.",
								files: [],
								mentions: [],
							})
						}
					>
						<Sparkles />
						Plan my day
					</Button>
				) : null}
			</div>

			{report ? <Collected report={report} /> : null}
			<QuickInvoice />
		</Card>
	);
}

/** How much of this year's invoicing has come in, as one meter. */
function Collected({ report }: { report: DashboardReport }) {
	const { currency } = report;
	const invoiced = amountIn(report.invoicedThisYear, currency);
	const received = amountIn(report.receivedThisYear, currency);
	const share = invoiced > 0 ? Math.min(100, Math.round((received / invoiced) * 100)) : 0;
	return (
		<div className="mt-6 flex flex-col gap-3 rounded-lg bg-muted/60 p-4">
			<div className="flex items-baseline justify-between gap-3">
				<span className="text-sm text-muted-foreground">
					Collected in {report.today.slice(0, 4)}
				</span>
				<span className="text-xl font-semibold tracking-tight tabular-nums">{share}%</span>
			</div>
			<span className="h-1.5 overflow-hidden rounded-full bg-foreground/[0.07]">
				<span className="block h-full rounded-full bg-brand-ink" style={{ width: `${share}%` }} />
			</span>
			<span className="text-xs text-muted-foreground tabular-nums">
				{money(received, currency)} of {money(invoiced, currency)} invoiced
			</span>
		</div>
	);
}

/** The clients billed most recently, as round initials: one click starts their next invoice. */
function QuickInvoice() {
	const { data: invoices = [] } = useInvoices();
	const { data: clients = [] } = useClients();
	const start = useStartInvoice();
	const recent = useMemo(() => {
		const latest = new Map<string, number>();
		for (const invoice of invoices) {
			if (!invoice.clientId) continue;
			latest.set(invoice.clientId, Math.max(latest.get(invoice.clientId) ?? 0, invoice.updatedAt));
		}
		const ranked = [...clients].sort(
			(a, b) => (latest.get(b.id) ?? 0) - (latest.get(a.id) ?? 0) || a.name.localeCompare(b.name),
		);
		return ranked.slice(0, 6);
	}, [invoices, clients]);

	return (
		<div className="mt-auto flex flex-col gap-3 pt-6">
			<div>
				<h3 className="text-[0.9375rem] font-medium tracking-[-0.01em]">Quick invoice</h3>
				<p className="text-sm text-muted-foreground">Start a draft for a recent client</p>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{recent.map((client) => (
					<Tooltip key={client.id}>
						<TooltipTrigger asChild>
							<button
								type="button"
								aria-label={`New invoice for ${client.name}`}
								disabled={start.isPending}
								onClick={() => void start.run(client.id)}
								className="pressable flex size-10 items-center justify-center rounded-full text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50"
								style={{ backgroundColor: colorFor(client.id) }}
							>
								{initialsOf(client.name)}
							</button>
						</TooltipTrigger>
						<TooltipContent>{client.name}</TooltipContent>
					</Tooltip>
				))}
				<Tooltip>
					<TooltipTrigger asChild>
						<Link
							to="/clients/new"
							aria-label="Add a client"
							className="flex size-10 items-center justify-center rounded-full border border-dashed text-muted-foreground transition-colors hover:border-solid hover:bg-accent hover:text-foreground"
						>
							<Plus className="size-4" />
						</Link>
					</TooltipTrigger>
					<TooltipContent>Add a client</TooltipContent>
				</Tooltip>
			</div>
		</div>
	);
}

// ── What needs doing ────────────────────────────────────────────────────────

/** "2/5" with a thin bar, and the arrow to the next one. */
function Pager({ index, count, onNext }: { index: number; count: number; onNext: () => void }) {
	if (count <= 1) return null;
	return (
		<button
			type="button"
			onClick={onNext}
			aria-label="Next"
			className="flex items-center gap-2.5 rounded-md px-1 py-0.5 text-xs text-muted-foreground tabular-nums transition-colors hover:text-foreground"
		>
			<span className="h-1 w-16 overflow-hidden rounded-full bg-muted">
				<span
					className="block h-full rounded-full bg-brand-ink transition-[width] duration-300 ease-snappy"
					style={{ width: `${((index + 1) / count) * 100}%` }}
				/>
			</span>
			{index + 1}/{count}
		</button>
	);
}

/** One invoice at a time, with what's owed on it set large on the right. */
function Spotlight({
	invoice,
	text,
	amountTone,
	note,
	link,
}: {
	invoice: InvoiceSummary;
	text: ReactNode;
	amountTone?: string;
	note: string;
	link: ReactNode;
}) {
	const owed = invoice.status === "draft" ? invoice.total : invoice.total - invoice.amountPaid;
	return (
		<div className="flex flex-1 gap-4">
			<div className="flex min-w-0 flex-1 flex-col gap-3">
				<p className="text-sm/relaxed text-pretty text-muted-foreground">{text}</p>
				<div className="mt-auto">{link}</div>
			</div>
			<div className="flex shrink-0 flex-col items-end justify-center gap-1 rounded-lg bg-muted/60 px-4 py-3 text-right">
				<span className={cn("text-lg font-semibold tracking-tight tabular-nums", amountTone)}>
					{formatAmount(owed, invoice.currency)}
				</span>
				<span className="font-mono text-[0.6875rem] text-muted-foreground">
					{invoice.currency} · {note}
				</span>
			</div>
		</div>
	);
}

function OverdueCard({ report }: { report: DashboardReport }) {
	const [index, setIndex] = useState(0);
	const list = report.overdueInvoices;
	const invoice = list[index % Math.max(list.length, 1)];
	return (
		<Card
			title="Overdue"
			aside={
				<Pager
					index={index % Math.max(list.length, 1)}
					count={list.length}
					onNext={() => setIndex((i) => i + 1)}
				/>
			}
			className="md:col-span-3"
		>
			{invoice ? (
				<Spotlight
					invoice={invoice}
					amountTone="text-destructive"
					note={dueText(invoice, report.today).replace(" overdue", " late")}
					text={
						<>
							<strong className="font-medium text-foreground">
								{invoice.clientName ?? "A client"}
							</strong>{" "}
							hasn't paid{" "}
							<span className="font-mono text-[0.8125rem] text-foreground">{invoice.number}</span>{" "}
							yet. A friendly reminder usually does it.
						</>
					}
					link={<CardLink to={`/invoices/${invoice.id}`}>Open invoice</CardLink>}
				/>
			) : (
				<CardEmpty
					icon={<CircleCheck className="text-success" />}
					title="Nothing overdue"
					text="Every issued invoice is still on time."
				/>
			)}
		</Card>
	);
}

function DraftsCard({ report }: { report: DashboardReport }) {
	const [index, setIndex] = useState(0);
	const list = report.drafts;
	const invoice = list[index % Math.max(list.length, 1)];
	const start = useStartInvoice();
	return (
		<Card
			title="Drafts"
			aside={
				<Pager
					index={index % Math.max(list.length, 1)}
					count={list.length}
					onNext={() => setIndex((i) => i + 1)}
				/>
			}
			className="md:col-span-3"
		>
			{invoice ? (
				<Spotlight
					invoice={invoice}
					note={`edited ${relativeTime(invoice.updatedAt, Date.now())}`}
					text={
						<>
							A draft for{" "}
							<strong className="font-medium text-foreground">
								{invoice.clientName ?? "no client yet"}
							</strong>{" "}
							is waiting.
							{report.draftCount > list.length
								? ` ${plural(report.draftCount, "draft")} in all.`
								: " Issue it when it looks right."}
						</>
					}
					link={<CardLink to={`/invoices/${invoice.id}`}>Finish draft</CardLink>}
				/>
			) : (
				<div className="flex flex-1 flex-col gap-3">
					<p className="text-sm/relaxed text-muted-foreground">
						No drafts waiting. Start one when there's something to bill.
					</p>
					<div className="mt-auto">
						<button
							type="button"
							onClick={() => void start.run()}
							className="group inline-flex items-center gap-1 text-sm font-medium hover:text-brand-ink"
						>
							<PenLine className="size-3.5" />
							Start a draft
						</button>
					</div>
				</div>
			)}
		</Card>
	);
}

/** Open invoices due in the next seven days, each a soft row. */
function DueSoonCard({ report }: { report: DashboardReport }) {
	return (
		<Card
			title="Due this week"
			aside={
				report.dueSoonTotal.count > 0 ? (
					<span className="text-xs text-muted-foreground tabular-nums">
						{report.dueSoonTotal.count}
					</span>
				) : null
			}
			className="md:col-span-2"
		>
			{report.dueSoon.length === 0 ? (
				<CardEmpty
					icon={<CircleDot />}
					title="Nothing due"
					text="No open invoices fall due in the next seven days."
				/>
			) : (
				<ul className="flex flex-col gap-2">
					{report.dueSoon.slice(0, 4).map((invoice) => (
						<li key={invoice.id}>
							<Link
								to={`/invoices/${invoice.id}`}
								className="flex items-center gap-3 rounded-lg bg-muted/50 px-2 py-2 transition-colors hover:bg-muted"
							>
								<DayLeaf
									date={invoice.dueDate}
									tone={invoice.dueDate === report.today ? "today" : "soon"}
								/>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="truncate text-sm">{invoice.clientName ?? "No client"}</span>
									<span className="truncate text-xs text-muted-foreground tabular-nums">
										{formatAmount(invoice.total - invoice.amountPaid, invoice.currency)}{" "}
										{invoice.currency}
									</span>
								</span>
							</Link>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
}

/** This year's biggest clients by what was invoiced, as bars against the largest. */
function TopClientsCard({ today }: { today: string }) {
	const year = today.slice(0, 4);
	const { data: report } = usePeriodReport({ from: `${year}-01-01`, to: today });
	const clients = (report?.clients ?? []).filter((c) => c.invoiced > 0).slice(0, 5);
	const total = report?.invoiced.amount ?? 0;
	return (
		<Card
			title="Top clients"
			aside={<span className="text-xs text-muted-foreground">{year}</span>}
			className="md:col-span-2"
		>
			{!report ? null : clients.length === 0 ? (
				<CardEmpty
					icon={<CircleDot />}
					title="No invoices yet"
					text={`Clients you invoice in ${year} rank here.`}
				/>
			) : (
				<ul className="flex flex-col gap-3.5">
					{clients.map((client) => {
						const share = total > 0 ? Math.round((client.invoiced / total) * 100) : 0;
						return (
							<li key={client.clientId ?? client.name} className="flex flex-col gap-1.5">
								<span className="flex items-baseline justify-between gap-3 text-sm">
									<span className="truncate">{client.name}</span>
									<span className="shrink-0 text-xs text-muted-foreground tabular-nums">
										{formatAmount(client.invoiced, report.currency)}
									</span>
								</span>
								<span className="flex items-center gap-2">
									<span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
										<span
											className="block h-full rounded-full bg-brand-ink"
											style={{ width: `${share}%` }}
										/>
									</span>
									<span className="w-8 shrink-0 text-right text-[0.6875rem] text-muted-foreground tabular-nums">
										{share}%
									</span>
								</span>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}

/** What's owed, split by when: late, due this week, later. A list and one segmented bar. */
function OwedCard({ report }: { report: DashboardReport }) {
	const { currency } = report;
	const overdue = amountIn(report.overdue, currency);
	const soon = amountIn(report.dueSoonTotal, currency);
	const later = Math.max(0, amountIn(report.outstanding, currency) - overdue - soon);
	const total = overdue + soon + later;
	const parts = [
		{ label: "Overdue", amount: overdue, color: "bg-destructive" },
		{ label: "Due this week", amount: soon, color: "bg-brand-ink" },
		{ label: "Due later", amount: later, color: "bg-brand-ink/35" },
	];
	const others = !report.conversion && report.currencies.length > 1;
	return (
		<Card
			title="What you're owed"
			aside={<span className="font-mono text-xs text-muted-foreground">{currency}</span>}
			className="md:col-span-2"
		>
			<ul className="flex flex-col gap-2.5">
				{parts.map((part) => (
					<li key={part.label} className="flex items-center gap-2.5 text-sm">
						<span className={cn("size-2.5 shrink-0 rounded-[3px]", part.color)} />
						<span className="flex-1 text-muted-foreground">{part.label}</span>
						<span className="tabular-nums">{formatAmount(part.amount, currency)}</span>
					</li>
				))}
			</ul>
			<div className="mt-auto flex h-9 gap-1 pt-5">
				{total === 0 ? (
					<span className="flex-1 rounded-md bg-muted" />
				) : (
					parts
						.filter((part) => part.amount > 0)
						.map((part) => (
							<span
								key={part.label}
								className={cn("min-w-2 rounded-md", part.color)}
								style={{ flexGrow: part.amount }}
								title={`${part.label}: ${money(part.amount, currency)}`}
							/>
						))
				)}
			</div>
			{others ? (
				<p className="mt-2 text-xs text-muted-foreground">Only invoices in {currency}.</p>
			) : null}
		</Card>
	);
}

// ── What happened ───────────────────────────────────────────────────────────

/** The latest events, newest first, each opening its invoice. */
function ActivityCard({ report }: { report: DashboardReport }) {
	const now = useNow().getTime();
	return (
		<Card title="Recent activity" className="lg:col-start-3">
			{report.activity.length === 0 ? (
				<CardEmpty
					icon={<CircleDot />}
					title="Nothing yet"
					text="Issued invoices, payments and reminders show up here."
				/>
			) : (
				<ul className="-mx-2 flex flex-col">
					{report.activity.slice(0, 6).map((entry) => {
						const look = EVENT_LOOK[entry.type] ?? { icon: CircleAlert, tone: "" };
						const Icon = look.icon;
						const amount = eventAmount(entry);
						return (
							<li key={entry.id}>
								<Link
									to={`/invoices/${entry.invoiceId}`}
									className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60"
								>
									<span
										className={cn(
											"flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted [&_svg]:size-4",
											look.tone,
										)}
									>
										<Icon />
									</span>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="truncate text-sm">{eventTitle(entry)}</span>
										<span className="truncate text-xs text-muted-foreground">
											{entry.clientName ? `${entry.clientName} · ` : ""}
											{relativeTime(entry.createdAt, now)}
										</span>
									</span>
									{amount ? (
										<span className={cn("shrink-0 text-sm tabular-nums", amount.tone)}>
											{amount.text}
										</span>
									) : null}
								</Link>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}

// ── Before the first invoice ────────────────────────────────────────────────

/** The few steps to a first invoice, ticked off as they're done. */
function GettingStarted() {
	const { data: clients = [] } = useClients();
	const { data: accounts = [] } = usePaymentAccounts();
	const start = useStartInvoice();
	const steps = [
		{ label: "Set up your business", done: true, to: "/settings/business" },
		{ label: "Add a payment account", done: accounts.length > 0, to: "/settings/payments" },
		{ label: "Add your first client", done: clients.length > 0, to: "/clients/new" },
	];
	return (
		<Card className="items-center justify-center gap-6 py-14 text-center lg:col-span-2">
			<div className="flex max-w-sm flex-col gap-2">
				<h2 className="text-lg font-medium tracking-tight">Ready for your first invoice</h2>
				<p className="text-sm/relaxed text-balance text-muted-foreground">
					Once you issue invoices, what you're owed, what's late and what came in each month shows
					up here.
				</p>
			</div>
			<ul className="flex w-full max-w-xs flex-col gap-1 text-left">
				{steps.map((step) => (
					<li key={step.label}>
						<Link
							to={step.to}
							className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[0.9375rem] transition-colors hover:bg-accent/60"
						>
							{step.done ? (
								<CircleCheck className="size-4 text-success" />
							) : (
								<Circle className="size-4 text-muted-foreground" />
							)}
							<span className={step.done ? "text-muted-foreground line-through" : undefined}>
								{step.label}
							</span>
						</Link>
					</li>
				))}
			</ul>
			<Button disabled={start.isPending} onClick={() => void start.run()}>
				<SquarePen />
				Create an invoice
			</Button>
		</Card>
	);
}
