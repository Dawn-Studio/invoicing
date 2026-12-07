import { easings } from "@dawnstudio/ui/motion";
import { ArrowUpRight, Download } from "lucide-react";
import {
	motion,
	useMotionValue,
	useReducedMotion,
	useScroll,
	useSpring,
	useTransform,
	type Variants,
} from "motion/react";
import { type ReactNode, useRef } from "react";
import { SpotlightGrid } from "./spotlight-grid";

const line: Variants = {
	hidden: { y: "110%" },
	visible: { y: "0%", transition: { duration: 1, ease: easings.out } },
};

/**
 * The closing screen: the call to action as big as the headline, a grid lit under the pointer,
 * and the name across the bottom, rising into place as you reach the end of the page.
 */
export function Finale() {
	const ref = useRef<HTMLDivElement>(null);
	const reduced = useReducedMotion();
	const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
	const wordmark = useTransform(scrollYProgress, [0.3, 1], ["55%", "0%"]);

	return (
		<section ref={ref} className="relative overflow-hidden border-b">
			<div className="relative mx-auto flex min-h-[calc(100svh-var(--header))] max-w-6xl flex-col border-x">
				<span
					aria-hidden="true"
					className="frame-mark -top-px -left-px -translate-x-1/2 -translate-y-1/2"
				/>
				<span
					aria-hidden="true"
					className="frame-mark -top-px -right-px translate-x-1/2 -translate-y-1/2"
				/>
				<SpotlightGrid fade="radial-gradient(ellipse at 50% 85%, black, transparent 70%)" />
				<div
					aria-hidden="true"
					className="pointer-events-none absolute -bottom-40 left-1/2 h-96 w-3/4 -translate-x-1/2 rounded-full bg-primary/15 blur-[140px]"
				/>
				<motion.div
					initial={reduced ? false : "hidden"}
					whileInView="visible"
					viewport={{ once: true, margin: "0px 0px -20% 0px" }}
					transition={{ staggerChildren: 0.1 }}
					className="relative flex flex-1 flex-col justify-center gap-10 px-5 py-24 sm:px-10 lg:gap-12 lg:px-14"
				>
					<h2 className="text-[clamp(3rem,12.5vw,7.5rem)] leading-[0.94] font-semibold tracking-[-0.055em]">
						<span className="block overflow-hidden pb-[0.08em]">
							<motion.span variants={line} className="block">
								Get paid for
							</motion.span>
						</span>
						<span className="block overflow-hidden pb-[0.08em]">
							<motion.span variants={line} className="block text-muted-foreground">
								what you make.
							</motion.span>
						</span>
					</h2>
					<motion.div
						variants={{
							hidden: { opacity: 0, y: 16 },
							visible: {
								opacity: 1,
								y: 0,
								transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] },
							},
						}}
						className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between"
					>
						<p className="max-w-md text-[1.0625rem] leading-relaxed text-muted-foreground">
							Download Invoicing for macOS, Windows or Linux and send your first invoice today. Your
							books never leave your computer.
						</p>
						<div className="flex flex-wrap gap-2.5">
							<Magnetic>
								<a
									href="/download"
									className="inline-flex h-12 items-center gap-2 rounded-lg bg-primary px-6 font-medium text-primary-foreground transition-[filter] hover:brightness-110 [&_svg]:size-4"
								>
									<Download />
									Download
								</a>
							</Magnetic>
							<a
								href="/changelog"
								className="inline-flex h-12 items-center gap-2 rounded-lg border bg-card px-6 font-medium transition-colors hover:bg-accent [&_svg]:size-4"
							>
								What's new
								<ArrowUpRight />
							</a>
						</div>
					</motion.div>
				</motion.div>
				<div aria-hidden="true" className="relative overflow-hidden border-t select-none">
					<motion.p
						style={reduced ? undefined : { y: wordmark }}
						className="text-center text-[min(21vw,15rem)] leading-[0.78] font-semibold tracking-[-0.065em] text-foreground/[0.07] dark:text-foreground/[0.06]"
					>
						Invoicing
					</motion.p>
				</div>
			</div>
		</section>
	);
}

/** Leans toward the pointer while it's near, and springs back when it leaves. */
function Magnetic({ children }: { children: ReactNode }) {
	const reduced = useReducedMotion();
	const x = useMotionValue(0);
	const y = useMotionValue(0);
	const springX = useSpring(x, { stiffness: 260, damping: 18, mass: 0.4 });
	const springY = useSpring(y, { stiffness: 260, damping: 18, mass: 0.4 });
	if (reduced) return <>{children}</>;
	return (
		<motion.div
			className="-m-4 p-4"
			style={{ x: springX, y: springY }}
			onPointerMove={(event) => {
				if (event.pointerType !== "mouse") return;
				const rect = event.currentTarget.getBoundingClientRect();
				x.set((event.clientX - rect.left - rect.width / 2) * 0.35);
				y.set((event.clientY - rect.top - rect.height / 2) * 0.35);
			}}
			onPointerLeave={() => {
				x.set(0);
				y.set(0);
			}}
		>
			{children}
		</motion.div>
	);
}
