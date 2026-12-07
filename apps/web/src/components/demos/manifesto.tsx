import { cn } from "@dawnstudio/ui/lib/utils";
import { type MotionValue, motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

/** Words wrapped in *asterisks* are the accent once they're read. */
const TEXT =
	"Your books live on *your computer.* Not on our servers, because *there aren't any.* No account to make, no subscription to forget, no outage to wait out. Open it on a plane. *It just works.*";

/**
 * A full-screen statement that reads itself: pinned while you scroll, each word lights up in
 * turn, from faint to full ink.
 */
export function Manifesto({ number }: { number: string }) {
	const ref = useRef<HTMLDivElement>(null);
	const reduced = useReducedMotion();
	const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

	let accent = false;
	const words = TEXT.split(" ").map((raw) => {
		const opens = raw.startsWith("*");
		if (opens) accent = true;
		const word = { text: raw.replaceAll("*", ""), accent };
		if (raw.endsWith("*")) accent = false;
		return word;
	});
	const caret = useTransform(scrollYProgress, [0, 0.92], ["0%", "100%"]);

	return (
		<div ref={ref} className="relative h-[280svh]">
			<div className="sticky top-[var(--header)] h-[calc(100svh-var(--header))] overflow-hidden">
				<div className="mx-auto flex h-full max-w-6xl flex-col justify-between border-x px-5 py-10 sm:px-10 lg:px-14 lg:py-16">
					<p className="flex items-center gap-2 font-mono text-[0.6875rem] tracking-[0.12em] text-muted-foreground uppercase">
						<span className="size-1.5 rounded-[1px] bg-brand-ink" />
						<span className="tabular-nums">{number}</span>
						<span className="text-border">/</span>
						Ownership
					</p>
					<p className="max-w-5xl text-[clamp(1.875rem,5.4vw,4.25rem)] leading-[1.06] font-semibold tracking-[-0.045em] text-balance">
						{words.map((word, index) => (
							<Word
								// biome-ignore lint/suspicious/noArrayIndexKey: the text never changes
								key={index}
								progress={scrollYProgress}
								range={[index / words.length, (index + 1) / words.length]}
								accent={word.accent}
								reduced={!!reduced}
							>
								{word.text}
							</Word>
						))}
					</p>
					<div className="flex items-center gap-4 font-mono text-[0.6875rem] tracking-[0.12em] text-muted-foreground uppercase">
						<span>On your disk</span>
						<span className="relative h-px flex-1 bg-border">
							<motion.span
								className="absolute inset-y-0 left-0 bg-primary"
								style={{ width: reduced ? "100%" : caret }}
							/>
						</span>
						<span>0 bytes sent to us</span>
					</div>
				</div>
			</div>
		</div>
	);
}

function Word({
	progress,
	range,
	accent,
	reduced,
	children,
}: {
	progress: MotionValue<number>;
	range: [number, number];
	accent: boolean;
	reduced: boolean;
	children: string;
}) {
	// Spread over most of the scroll, leaving a beat at the end with everything lit.
	const start = range[0] * 0.85;
	const end = range[1] * 0.85;
	const opacity = useTransform(progress, [start, end], [0.12, 1]);
	const y = useTransform(progress, [start, end], [8, 0]);
	return (
		<>
			<motion.span
				className={cn("inline-block", accent && "text-brand-ink")}
				style={reduced ? undefined : { opacity, y }}
			>
				{children}
			</motion.span>{" "}
		</>
	);
}
