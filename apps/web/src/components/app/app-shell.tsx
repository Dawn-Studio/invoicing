import { cn } from "@dawnstudio/ui/lib/utils";
import { transitions } from "@dawnstudio/ui/motion";
import {
	ChartColumn,
	ChevronDown,
	FileText,
	House,
	LayoutDashboard,
	type LucideIcon,
	Package,
	PanelLeft,
	Plus,
	Settings,
	Sparkles,
	SquarePen,
	Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ClientsView, DashboardView, InvoicesView, ReportsView } from "./views";

type ViewId = "dashboard" | "reports" | "invoices" | "clients";

const NAV: {
	group?: string;
	items: { id: ViewId | "home" | "items"; label: string; icon: LucideIcon }[];
}[] = [
	{
		items: [
			{ id: "home", label: "Home", icon: House },
			{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
			{ id: "reports", label: "Reports", icon: ChartColumn },
		],
	},
	{
		group: "Billing",
		items: [
			{ id: "invoices", label: "Invoices", icon: FileText },
			{ id: "clients", label: "Clients", icon: Users },
			{ id: "items", label: "Items", icon: Package },
		],
	},
];

const TITLES: Record<ViewId, string> = {
	dashboard: "Dashboard",
	reports: "Reports",
	invoices: "Invoices",
	clients: "Clients",
};

const isView = (id: string): id is ViewId => id in TITLES;

/**
 * The desktop app, rebuilt in HTML with the app's own tokens: the inset sidebar, the frosted
 * title bar and the panels. The sidebar works, so visitors can click around.
 */
export function AppShell({ className }: { className?: string }) {
	const [view, setView] = useState<ViewId>("dashboard");
	return (
		<div
			className={cn(
				"flex h-[560px] overflow-hidden rounded-xl border bg-sidebar text-left shadow-window sm:h-[580px]",
				className,
			)}
		>
			{/* Sidebar */}
			<aside className="hidden w-60 shrink-0 flex-col px-2 pb-2 md:flex">
				<div className="flex h-11 items-center gap-1.5 px-2" aria-hidden="true">
					<span className="size-3 rounded-full bg-[#ff5f57]" />
					<span className="size-3 rounded-full bg-[#febc2e]" />
					<span className="size-3 rounded-full bg-[#28c840]" />
				</div>
				<div className="flex items-center gap-1 pb-2">
					<span className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 font-medium">
						<span className="flex size-5 items-center justify-center rounded-[5px] bg-[#8b5cf6] text-[9px] font-semibold text-white">
							DS
						</span>
						<span className="truncate">Dawn Studio</span>
						<ChevronDown className="size-3.5 text-muted-foreground" />
					</span>
					<span className="flex size-7 items-center justify-center text-muted-foreground [&_svg]:size-4">
						<Sparkles />
					</span>
					<span className="flex size-7 items-center justify-center text-muted-foreground [&_svg]:size-4">
						<SquarePen />
					</span>
				</div>
				<nav className="flex flex-1 flex-col gap-3" aria-label="App preview">
					{NAV.map((section) => (
						<div key={section.group ?? "overview"} className="flex flex-col gap-0.5">
							{section.group ? (
								<span className="flex h-7 items-center px-2 text-xs font-medium text-muted-foreground">
									{section.group}
								</span>
							) : null}
							{section.items.map((item) => {
								const active = item.id === view;
								const clickable = isView(item.id);
								return (
									<button
										key={item.id}
										type="button"
										disabled={!clickable}
										onClick={() => clickable && setView(item.id as ViewId)}
										className={cn(
											"relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-left text-sidebar-foreground/85 transition-colors [&_svg]:size-4",
											clickable ? "hover:bg-sidebar-accent" : "cursor-default",
											active && "font-medium text-sidebar-accent-foreground",
										)}
									>
										{active ? (
											<motion.span
												layoutId="app-nav"
												transition={transitions.snappy}
												className="absolute inset-0 rounded-md bg-primary/15 dark:bg-primary/10"
											/>
										) : null}
										<item.icon
											className={cn(
												"relative",
												active ? "text-brand-ink" : "text-muted-foreground",
											)}
										/>
										<span className="relative">{item.label}</span>
									</button>
								);
							})}
						</div>
					))}
				</nav>
				<span className="flex h-8 items-center gap-2.5 px-2.5 text-sidebar-foreground/85 [&_svg]:size-4 [&_svg]:text-muted-foreground">
					<Settings />
					Settings
				</span>
			</aside>

			{/* The screen, inset like the app's */}
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden border-l bg-background md:my-1.5 md:mr-1.5 md:rounded-lg md:border">
				<header className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
					<PanelLeft className="size-4 text-muted-foreground" />
					<h3 className="text-[0.9375rem] font-medium">{TITLES[view]}</h3>
					<div className="ml-auto flex items-center gap-2">
						{view === "invoices" ? (
							<span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground">
								<Plus className="size-3.5" /> New invoice
							</span>
						) : (
							<span className="inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs">
								EUR <ChevronDown className="size-3 text-muted-foreground" />
							</span>
						)}
					</div>
				</header>
				{/* Mobile: the nav becomes tabs above the screen. */}
				<div className="flex gap-1 overflow-x-auto border-b px-2 py-1.5 md:hidden">
					{(Object.keys(TITLES) as ViewId[]).map((id) => (
						<button
							key={id}
							type="button"
							onClick={() => setView(id)}
							className={cn(
								"shrink-0 rounded-md px-2.5 py-1 text-xs text-muted-foreground",
								id === view && "bg-primary/15 font-medium text-foreground",
							)}
						>
							{TITLES[id]}
						</button>
					))}
				</div>
				<div className="relative min-h-0 flex-1 overflow-hidden">
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={view}
							initial={{ opacity: 0, y: 6 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0 }}
							transition={{ ...transitions.smooth, opacity: { duration: 0.15 } }}
							className="absolute inset-0 overflow-hidden"
						>
							{view === "dashboard" ? <DashboardView /> : null}
							{view === "invoices" ? <InvoicesView /> : null}
							{view === "clients" ? <ClientsView /> : null}
							{view === "reports" ? <ReportsView /> : null}
						</motion.div>
					</AnimatePresence>
				</div>
			</div>
		</div>
	);
}
