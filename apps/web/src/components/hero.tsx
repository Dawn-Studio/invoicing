import { easings, transitions } from "@dawnstudio/ui/motion";
import { ArrowRight, Download } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform, type Variants } from "motion/react";
import { useRef } from "react";
import { AppShell } from "./app/app-shell";
import { SpotlightGrid } from "./spotlight-grid";

const rise = {
	hidden: { opacity: 0, y: 14, filter: "blur(6px)" },
	visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: transitions.smooth },
};

/** Each headline line slides up out of its own mask. */
const line: Variants = {
	hidden: { y: "110%" },
	visible: { y: "0%", transition: { duration: 1.1, ease: easings.out } },
};

const FACTS = ["Local-first", "No account", "Any currency", "macOS · Windows · Linux"];

/**
 * The first screen: a headline as tall as the window allows, on a grid that lights up under the
 * pointer. Below it the app itself, which unfolds from a tilted card to flat as you scroll to it.
 */
export function Hero({ version }: { version?: string }) {
	const reduced = useReducedMotion();
	return (
		<section className="relative border-b">
			<div className="relative mx-auto max-w-6xl border-x">
				<div className="relative flex min-h-[calc(100svh-var(--header))] flex-col">
					<SpotlightGrid />
					<div
						aria-hidden="true"
						className="pointer-events-none absolute top-1/3 left-1/2 h-72 w-3/4 -translate-x-1/2 rounded-full bg-primary/10 blur-[140px]"
					/>
					<motion.div
						initial={reduced ? false : "hidden"}
						animate="visible"
						transition={{ staggerChildren: 0.09, delayChildren: 0.1 }}
						className="relative flex flex-1 flex-col justify-center gap-12 px-5 py-20 sm:px-10 lg:gap-16 lg:px-14"
					>
						<motion.a
							variants={rise}
							href="/changelog"
							className="group inline-flex items-center gap-2 self-start rounded-md border bg-card py-1 pr-2.5 pl-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
						>
							<span className="rounded-[5px] bg-primary px-1.5 py-0.5 font-mono text-[0.6875rem] font-medium text-primary-foreground">
								{version ? `v${version}` : "New"}
							</span>
							Now on macOS, Windows and Linux
							<ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
						</motion.a>
						<h1 className="text-[clamp(3.25rem,14vw,8.5rem)] leading-[0.92] font-semibold tracking-[-0.055em]">
							<span className="block overflow-hidden pb-[0.08em]">
								<motion.span variants={line} className="block">
									Every invoice,
								</motion.span>
							</span>
							<span className="block overflow-hidden pb-[0.08em]">
								<motion.span variants={line} className="block text-muted-foreground">
									accounted for.
								</motion.span>
							</span>
						</h1>
						<div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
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
									className="group inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-5 font-medium text-background transition-[opacity,transform] hover:opacity-90 active:scale-[0.98] [&_svg]:size-4"
								>
									<Download className="transition-transform group-hover:translate-y-0.5" />
									Download Invoicing
								</a>
								<a
									href="#product"
									className="inline-flex h-11 items-center gap-2 rounded-lg border bg-card px-5 font-medium transition-colors hover:bg-accent"
								>
									See how it works
								</a>
							</motion.div>
						</div>
					</motion.div>
					<ul
						className="relative grid grid-cols-2 border-t bg-background/60 font-mono text-[0.6875rem] tracking-[0.08em] text-muted-foreground uppercase backdrop-blur-sm sm:grid-cols-4"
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
				<AppStage />
			</div>
		</section>
	);
}

/** The working app on a faint grid. Tilted back and smaller until it scrolls up into place. */
function AppStage() {
	const ref = useRef<HTMLDivElement>(null);
	const reduced = useReducedMotion();
	const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.12"] });
	const rotateX = useTransform(scrollYProgress, [0, 1], [28, 0]);
	const scale = useTransform(scrollYProgress, [0, 1], [0.82, 1]);
	const opacity = useTransform(scrollYProgress, [0, 0.5], [0.35, 1]);
	const glow = useTransform(scrollYProgress, [0, 1], [0.2, 1]);

	return (
		<div ref={ref} className="relative border-t px-3 pt-10 sm:px-10 sm:pt-16 lg:px-14 lg:pt-20">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
			/>
			<motion.div
				aria-hidden="true"
				style={reduced ? undefined : { opacity: glow }}
				className="pointer-events-none absolute top-0 left-1/2 h-72 w-2/3 -translate-x-1/2 rounded-full bg-primary/15 blur-[120px]"
			/>
			<div className="relative" style={{ perspective: 1800 }}>
				<motion.div
					style={reduced ? undefined : { rotateX, scale, opacity, transformOrigin: "50% 0%" }}
				>
					<AppShell className="rounded-b-none border-b-0" />
				</motion.div>
			</div>
		</div>
	);
}
