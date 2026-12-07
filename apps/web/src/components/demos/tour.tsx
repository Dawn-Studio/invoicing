import { cn } from "@dawnstudio/ui/lib/utils";
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";

interface Screenshot {
	src: string;
	srcSet: string;
	width: number;
	height: number;
}

export interface TourShot {
	id: string;
	label: string;
	caption: string;
	light: Screenshot;
	dark: Screenshot;
	alt: string;
}

/**
 * Real screenshots of the app on one long strip. The section pins to the screen and scrolling
 * down slides the strip sideways, one screen at a time. Both themes are in the markup and CSS
 * shows the site's, so the hidden one never downloads.
 */
export function Tour({ shots, number }: { shots: TourShot[]; number: string }) {
	const ref = useRef<HTMLDivElement>(null);
	const track = useRef<HTMLDivElement>(null);
	const [distance, setDistance] = useState(0);
	const [active, setActive] = useState(0);

	// How far the strip has to travel: its width past the window's.
	useLayoutEffect(() => {
		const element = track.current;
		if (!element) return;
		const measure = () => setDistance(Math.max(0, element.scrollWidth - window.innerWidth));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		window.addEventListener("resize", measure);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", measure);
		};
	}, []);

	const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
	const raw = useTransform(scrollYProgress, [0, 1], [0, -distance]);
	const x = useSpring(raw, { stiffness: 260, damping: 40, mass: 0.6 });
	const bar = useTransform(scrollYProgress, [0, 1], [0, 1]);
	useMotionValueEvent(scrollYProgress, "change", (value) =>
		setActive(Math.min(shots.length - 1, Math.round(value * (shots.length - 1)))),
	);

	return (
		<div ref={ref} className="relative" style={{ height: `calc(100svh + ${distance}px)` }}>
			<div className="sticky top-[var(--header)] flex h-[calc(100svh-var(--header))] flex-col overflow-hidden">
				<div className="mx-auto flex w-full max-w-6xl items-end justify-between gap-6 border-x px-5 pt-10 pb-8 sm:px-10 lg:px-14 lg:pt-14">
					<div className="flex flex-col gap-4">
						<p className="flex items-center gap-2 font-mono text-[0.6875rem] tracking-[0.12em] text-muted-foreground uppercase">
							<span className="size-1.5 rounded-[1px] bg-brand-ink" />
							<span className="tabular-nums">{number}</span>
							<span className="text-border">/</span>
							Tour
						</p>
						<h2 className="text-[2rem] leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-[2.75rem]">
							The real thing, screen by screen
						</h2>
					</div>
					<p className="hidden shrink-0 font-mono text-sm text-muted-foreground tabular-nums sm:block">
						<span className="text-foreground">{String(active + 1).padStart(2, "0")}</span> /{" "}
						{String(shots.length).padStart(2, "0")}
					</p>
				</div>
				<div className="relative min-h-0 flex-1">
					<motion.div
						ref={track}
						style={{ x }}
						className="flex h-full w-max items-center gap-6 px-[max(1.25rem,calc((100vw-72rem)/2+3.5rem))] sm:gap-10"
					>
						{shots.map((shot, index) => (
							<figure
								key={shot.id}
								className={cn(
									"flex w-[min(85vw,60rem,calc((100svh-var(--header)-16rem)*1.6))] shrink-0 flex-col gap-4 transition-opacity duration-500",
									index === active ? "opacity-100" : "opacity-45",
								)}
							>
								<div className="relative overflow-hidden rounded-xl border bg-card shadow-window">
									<div
										className="relative"
										style={{ aspectRatio: `${shot.dark.width} / ${shot.dark.height}` }}
									>
										{(["light", "dark"] as const).map((mode) => (
											<img
												key={mode}
												src={shot[mode].src}
												srcSet={shot[mode].srcSet}
												sizes="(min-width: 1200px) 960px, 85vw"
												alt={shot.alt}
												width={shot[mode].width}
												height={shot[mode].height}
												loading="lazy"
												decoding="async"
												className={cn(
													"size-full object-cover object-top",
													mode === "light" ? "dark:hidden" : "hidden dark:block",
												)}
											/>
										))}
										{/* macOS traffic lights where the window draws them. */}
										{["1.26%", "2.83%", "4.40%"].map((left, i) => (
											<span
												key={left}
												aria-hidden="true"
												className="absolute top-[2.01%] aspect-square w-[0.94%] rounded-full"
												style={{ left, backgroundColor: ["#ff5f57", "#febc2e", "#28c840"][i] }}
											/>
										))}
									</div>
								</div>
								<figcaption className="flex items-baseline gap-3 text-sm">
									<span className="font-mono text-xs text-brand-ink tabular-nums">
										{String(index + 1).padStart(2, "0")}
									</span>
									<span className="font-medium">{shot.label}</span>
									<span className="truncate text-muted-foreground">{shot.caption}</span>
								</figcaption>
							</figure>
						))}
					</motion.div>
				</div>
				<div className="mx-auto w-full max-w-6xl border-x px-5 pb-8 sm:px-10 lg:px-14">
					<span className="block h-px bg-border">
						<motion.span className="block h-full origin-left bg-primary" style={{ scaleX: bar }} />
					</span>
				</div>
			</div>
		</div>
	);
}
