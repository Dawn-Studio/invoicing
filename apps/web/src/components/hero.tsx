import { transitions } from "@dawnstudio/ui/motion";
import { ArrowRight, Download } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AppShell } from "./app/app-shell";

const rise = {
	hidden: { opacity: 0, y: 14, filter: "blur(6px)" },
	visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: transitions.smooth },
};

const FACTS = ["Local-first", "No account", "Any currency", "macOS · Windows · Linux"];

/** Headline and calls to action, then the app itself, working, in the frame. */
export function Hero({ version }: { version?: string }) {
	const reduced = useReducedMotion();
	return (
		<section className="relative border-b">
			<div className="relative mx-auto max-w-6xl border-x">
				<motion.div
					initial={reduced ? false : "hidden"}
					animate="visible"
					transition={{ staggerChildren: 0.07 }}
					className="grid gap-12 px-5 pt-20 pb-20 sm:px-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-end lg:gap-16 lg:px-14 lg:pt-32 lg:pb-24"
				>
					<div className="flex flex-col items-start gap-8">
						<motion.a
							variants={rise}
							href="/changelog"
							className="group inline-flex items-center gap-2 rounded-md border bg-card py-1 pr-2.5 pl-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
						>
							<span className="rounded-[5px] bg-primary px-1.5 py-0.5 font-mono text-[0.6875rem] font-medium text-primary-foreground">
								{version ? `v${version}` : "New"}
							</span>
							Now on macOS, Windows and Linux
							<ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
						</motion.a>
						<motion.h1
							variants={rise}
							className="text-[2.85rem] leading-[0.98] font-semibold tracking-[-0.05em] text-balance sm:text-[4.75rem]"
						>
							Every invoice,
							<br />
							<span className="text-muted-foreground">accounted for.</span>
						</motion.h1>
					</div>
					<div className="flex flex-col items-start gap-8">
						<motion.p
							variants={rise}
							className="max-w-md text-[1.0625rem] leading-relaxed text-pretty text-muted-foreground"
						>
							Branded invoices, payments, clients and reports in one fast desktop app for
							freelancers and small studios. Your books live on your disk, not on our servers.
						</motion.p>
						<motion.div variants={rise} className="flex flex-wrap gap-2.5">
							<a
								href="/download"
								className="group inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 font-medium text-background transition-[opacity,transform] hover:opacity-90 active:scale-[0.98] [&_svg]:size-4"
							>
								<Download className="transition-transform group-hover:translate-y-0.5" />
								Download Invoicing
							</a>
							<a
								href="#product"
								className="inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-4 font-medium transition-colors hover:bg-accent"
							>
								See how it works
							</a>
						</motion.div>
					</div>
				</motion.div>

				{/* The product, on a faint grid, fading into the next band. */}
				<div className="relative border-t px-3 pt-3 sm:px-10 sm:pt-12 lg:px-14 lg:pt-16">
					<div
						aria-hidden="true"
						className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
					/>
					<div
						aria-hidden="true"
						className="pointer-events-none absolute top-0 left-1/2 h-64 w-2/3 -translate-x-1/2 rounded-full bg-primary/15 blur-[120px]"
					/>
					<motion.div
						initial={reduced ? false : { opacity: 0, y: 48 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ ...transitions.smooth, delay: 0.35 }}
						className="relative"
					>
						<AppShell className="rounded-b-none border-b-0" />
					</motion.div>
				</div>
				<ul
					className="grid grid-cols-2 border-t font-mono text-[0.6875rem] tracking-[0.08em] text-muted-foreground uppercase sm:grid-cols-4"
					aria-label="Highlights"
				>
					{FACTS.map((fact, index) => (
						<li
							key={fact}
							className={`flex items-center gap-2 px-5 py-6 sm:px-8 lg:py-7 ${index % 2 === 1 ? "border-l" : ""} ${index > 1 ? "border-t sm:border-t-0" : ""} ${index === 2 ? "sm:border-l" : ""}`}
						>
							<span className="size-1 rounded-full bg-brand-ink" />
							{fact}
						</li>
					))}
				</ul>
			</div>
		</section>
	);
}
