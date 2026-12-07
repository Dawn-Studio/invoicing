import { useRef } from "react";
import { useCountUp, useVisible } from "./shared";

const STATS = [
	{ value: 60, unit: "sec", label: "Blank page to sent invoice", code: "TIME" },
	{ value: 0, unit: "accts", label: "Sign-ups. It's your computer", code: "ACCT" },
	{ value: 14, unit: "days", label: "Of daily backups, kept for you", code: "BKUP" },
	{ value: 3, unit: "OS", label: "macOS, Windows and Linux", code: "PLAT" },
];

/** Key figures in cells that share hairlines, like a terminal's quote board. */
export function Stats() {
	const ref = useRef<HTMLDivElement>(null);
	const visible = useVisible(ref, true);
	return (
		<div ref={ref} className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
			{STATS.map((stat, index) => (
				<Stat key={stat.label} {...stat} visible={visible} delay={index * 0.12} />
			))}
		</div>
	);
}

function Stat({
	value,
	unit,
	label,
	code,
	visible,
	delay,
}: {
	value: number;
	unit: string;
	label: string;
	code: string;
	visible: boolean;
	delay: number;
}) {
	const current = useCountUp(value, visible, 1.4 + delay);
	return (
		<div className="flex flex-col gap-12 bg-background px-5 py-10 sm:px-8 sm:py-12 lg:py-16">
			<p className="flex items-center justify-between font-mono text-[0.6875rem] tracking-[0.1em] text-muted-foreground uppercase">
				{code}
				<span className="size-1.5 rounded-full bg-brand-ink" />
			</p>
			<div>
				<p className="flex items-baseline gap-2">
					<span className="text-4xl font-medium tracking-[-0.04em] tabular-nums sm:text-5xl">
						{Math.round(current)}
					</span>
					<span className="rounded-[5px] border bg-muted/40 px-1.5 py-px font-mono text-[0.6875rem] text-muted-foreground uppercase">
						{unit}
					</span>
				</p>
				<p className="mt-3 text-sm text-muted-foreground">{label}</p>
			</div>
		</div>
	);
}
