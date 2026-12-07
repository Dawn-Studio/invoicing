import { SidebarTrigger, useSidebar } from "@dawnstudio/ui/components/sidebar";
import { cn } from "@dawnstudio/ui/lib/utils";
import { rise, stagger } from "@dawnstudio/ui/motion";
import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import type * as React from "react";
import { Link, useLocation } from "react-router";
import { sectionIcon } from "../lib/nav";

interface PageProps {
	title: React.ReactNode;
	/** Shows "‹ label" before the title, linking to `to`. */
	back?: { to: string; label: string };
	actions?: React.ReactNode;
	/** Edge to edge, without the centred column: lists whose rows run the full width. */
	flush?: boolean;
	/** A grey ground for screens built from cards (the dashboard). */
	canvas?: boolean;
	children: React.ReactNode;
	className?: string;
}

/**
 * A routed screen: a frosted title bar (also the window drag area) that content scrolls
 * under, and a column of panels.
 */
export function Page({ title, back, actions, flush, canvas, children, className }: PageProps) {
	const { state } = useSidebar();
	const Icon = sectionIcon(useLocation().pathname);
	return (
		<div
			className={cn("h-full min-h-0 overflow-y-auto", canvas && "bg-sidebar")}
			data-slot="page-scroll"
		>
			<header
				className={cn(
					"app-drag sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-xl backdrop-saturate-150",
					// With the sidebar hidden, the macOS traffic lights sit over the title bar.
					state === "collapsed" && "in-data-[platform=darwin]:pl-22",
				)}
			>
				<SidebarTrigger className="app-no-drag size-7 text-muted-foreground" />
				<div className="flex min-w-0 items-center gap-2 text-sm">
					{Icon ? (
						<span className="icon-chip size-[22px] rounded-md text-foreground/75">
							<Icon />
						</span>
					) : null}
					{back ? (
						<>
							<Link
								to={back.to}
								className="app-no-drag -mx-1 flex items-center gap-0.5 rounded-md px-1 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
							>
								{back.label}
							</Link>
							<ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
						</>
					) : null}
					<h1 className="truncate font-medium">{title}</h1>
				</div>
				<div className="app-no-drag ml-auto flex items-center gap-2">{actions}</div>
			</header>
			<main>
				<motion.div
					variants={stagger(0.05)}
					initial="hidden"
					animate="visible"
					className={cn(
						flush ? "flex flex-col pb-24" : "mx-auto flex max-w-3xl flex-col gap-6 px-6 pt-6 pb-24",
						className,
					)}
				>
					{children}
				</motion.div>
			</main>
		</div>
	);
}

/** Wraps a block of a page so it animates in with its siblings. */
export function PageSection({ className, ...props }: React.ComponentProps<typeof motion.div>) {
	return <motion.div variants={rise} className={className} {...props} />;
}
