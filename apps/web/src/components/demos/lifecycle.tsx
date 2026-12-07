import { cn } from "@dawnstudio/ui/lib/utils";
import { transitions } from "@dawnstudio/ui/motion";
import { Check, CircleCheck, Landmark, Lock, Mail, Send, Wallet } from "lucide-react";
import {
	AnimatePresence,
	motion,
	useMotionValueEvent,
	useReducedMotion,
	useScroll,
	useTransform,
} from "motion/react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Status, StatusBadge } from "../app/views";
import { money, useCountUp } from "./shared";

const STEPS = [
	{
		label: "Draft",
		title: "Write it in a minute",
		body: "Pick a client and add lines from your saved items. The total adds itself up, taxes included.",
	},
	{
		label: "Issue",
		title: "Issue it, and it's on record",
		body: "Issuing gives it the next number in your sequence and locks it, so what you sent is what you keep.",
	},
	{
		label: "Send",
		title: "Send it from the app",
		body: "Email the PDF from Invoicing, through your own email, with a Stripe payment link if you like.",
	},
	{
		label: "Get paid",
		title: "Record what comes in",
		body: "Part payments leave the rest open. Late invoices stand out everywhere until they're settled.",
	},
	{
		label: "Paid",
		title: "Paid. On to the next.",
		body: "The status, the balance and the dashboard follow on their own. No spreadsheet to update.",
	},
];

const LINES = [
	{ description: "Brand identity", qty: "1", amount: 4200 },
	{ description: "Marketing website", qty: "1", amount: 6800 },
	{ description: "Design support", qty: "12 h", amount: 1140 },
];
const TOTAL = LINES.reduce((sum, line) => sum + line.amount, 0);
const PAYMENTS = [
	{ date: "Dec 4", method: "Bank transfer", icon: Landmark, amount: 5000 },
	{ date: "Dec 9", method: "Stripe", icon: Wallet, amount: TOTAL - 5000 },
];
const NUMBER = "INV-2026-0058";

interface Stage {
	step: number;
	lines: number;
	payments: number;
}

/**
 * One invoice's whole life, pinned to the screen while you scroll: lines type in, it's issued
 * and numbered, sent, paid in two parts, and stamped. Scrolling back runs it in reverse.
 */
export function Lifecycle({ number }: { number: string }) {
	const ref = useRef<HTMLDivElement>(null);
	const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
	const [stage, setStage] = useState<Stage>({ step: 0, lines: 0, payments: 0 });

	useMotionValueEvent(scrollYProgress, "change", (value) => {
		const scaled = Math.min(Math.max(value, 0) * STEPS.length, STEPS.length - 0.001);
		const step = Math.floor(scaled);
		const local = scaled - step;
		const next = {
			step,
			lines: step > 0 ? LINES.length : Math.min(LINES.length, Math.floor(local * 4.5)),
			payments: step < 3 ? 0 : step === 3 ? (local > 0.35 ? 1 : 0) : PAYMENTS.length,
		};
		setStage((prev) =>
			prev.step === next.step && prev.lines === next.lines && prev.payments === next.payments
				? prev
				: next,
		);
	});

	const rail = useTransform(scrollYProgress, [0, 1], [0, 1]);
	const tilt = useTransform(scrollYProgress, [0, 0.5, 1], [-2.5, 0.5, -1]);
	const step = STEPS[stage.step] ?? STEPS[0];

	return (
		<div ref={ref} className="relative h-[500svh]">
			<div className="sticky top-[var(--header)] h-[calc(100svh-var(--header))] overflow-hidden">
				<div className="mx-auto grid h-full max-w-6xl grid-rows-[auto_minmax(0,1fr)] border-x lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-1">
					{/* The words: which step, what it means, and how far along. */}
					<div className="flex flex-col gap-6 border-b px-5 pt-8 pb-6 sm:px-10 lg:justify-between lg:gap-10 lg:border-r lg:border-b-0 lg:px-14 lg:py-16">
						<p className="flex items-center gap-2 font-mono text-[0.6875rem] tracking-[0.12em] text-muted-foreground uppercase">
							<span className="size-1.5 rounded-[1px] bg-brand-ink" />
							<span className="tabular-nums">{number}</span>
							<span className="text-border">/</span>
							Flow
						</p>
						<div className="relative min-h-[8.5rem] sm:min-h-[10rem] lg:min-h-[15rem]">
							<AnimatePresence mode="popLayout" initial={false}>
								<motion.div
									key={stage.step}
									initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
									animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
									exit={{ opacity: 0, y: -24, filter: "blur(8px)" }}
									transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
									className="flex flex-col gap-3 lg:gap-5"
								>
									<h2 className="text-[1.75rem] leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-[2.5rem] lg:text-[3.25rem]">
										{step.title}
									</h2>
									<p className="max-w-sm text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground sm:text-[1.0625rem]">
										{step.body}
									</p>
								</motion.div>
							</AnimatePresence>
						</div>
						{/* Phones: five segments. */}
						<div className="flex gap-1 lg:hidden" aria-hidden="true">
							{STEPS.map((item, index) => (
								<span key={item.label} className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
									<motion.span
										className="block h-full origin-left bg-primary"
										animate={{ scaleX: index <= stage.step ? 1 : 0 }}
										transition={transitions.smooth}
									/>
								</span>
							))}
						</div>
						{/* Larger screens: the steps on a rail that fills as you scroll. */}
						<ol className="relative hidden flex-col gap-3.5 lg:flex">
							<span
								className="absolute top-2 bottom-2 left-[9px] w-px bg-border"
								aria-hidden="true"
							/>
							<motion.span
								aria-hidden="true"
								className="absolute top-2 bottom-2 left-[9px] w-px origin-top bg-primary"
								style={{ scaleY: rail }}
							/>
							{STEPS.map((item, index) => {
								const done = index < stage.step;
								const active = index === stage.step;
								return (
									<li key={item.label} className="relative flex items-center gap-3.5 text-sm">
										<span
											className={cn(
												"relative flex size-[19px] items-center justify-center rounded-full border bg-background font-mono text-[0.625rem] transition-colors duration-300",
												active && "border-primary bg-primary text-primary-foreground",
												done && "border-brand-ink/60 text-brand-ink",
												!active && !done && "text-muted-foreground",
											)}
										>
											{done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
										</span>
										<span
											className={cn(
												"transition-colors duration-300",
												active ? "font-medium text-foreground" : "text-muted-foreground",
											)}
										>
											{item.label}
										</span>
									</li>
								);
							})}
						</ol>
					</div>

					{/* The invoice itself. */}
					<div className="panel-stage relative flex items-center justify-center overflow-hidden px-4 py-8 sm:px-10 lg:px-14">
						<motion.div style={{ rotate: tilt }} className="relative w-full max-w-[27rem]">
							<Paper stage={stage} />
							<Notes stage={stage} />
						</motion.div>
					</div>
				</div>
			</div>
		</div>
	);
}

function statusOf({ step, payments }: Stage): Status {
	if (step === 0) return "draft";
	if (step >= 4) return "paid";
	if (payments > 0) return "partial";
	return "open";
}

/** The printed page, as the app's live preview draws it. */
function Paper({ stage }: { stage: Stage }) {
	const reduced = useReducedMotion();
	const subtotal = LINES.slice(0, stage.lines).reduce((sum, line) => sum + line.amount, 0);
	const paid = PAYMENTS.slice(0, stage.payments).reduce((sum, payment) => sum + payment.amount, 0);
	const due = useCountUp(subtotal - paid, true, 0.9);
	const total = useCountUp(subtotal, true, 0.9);
	const status = statusOf(stage);

	return (
		<div className="relative">
			{/* A copy of the page that flies off when it's sent. */}
			<AnimatePresence>
				{stage.step === 2 && !reduced ? (
					<motion.div
						key="ghost"
						aria-hidden="true"
						initial={{ opacity: 0.7, x: 0, y: 0, scale: 1, rotate: 0 }}
						animate={{ opacity: 0, x: 260, y: -220, scale: 0.15, rotate: 18 }}
						exit={{ opacity: 0 }}
						transition={{ duration: 0.9, ease: [0.5, 0, 0.75, 0] }}
						className="absolute inset-0 z-20 rounded-lg border border-primary/40 bg-white"
					/>
				) : null}
			</AnimatePresence>

			<div className="relative overflow-hidden rounded-lg bg-white p-5 text-[#1c1d1f] shadow-window ring-1 ring-black/5 sm:p-7">
				{/* "DRAFT" across the page until it's issued. */}
				<AnimatePresence>
					{stage.step === 0 ? (
						<motion.span
							aria-hidden="true"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0, scale: 1.3 }}
							transition={{ duration: 0.4 }}
							className="pointer-events-none absolute inset-0 flex -rotate-[24deg] items-center justify-center text-[5.5rem] font-bold tracking-[0.1em] text-black/[0.04] select-none"
						>
							DRAFT
						</motion.span>
					) : null}
				</AnimatePresence>

				<div className="flex items-start justify-between gap-4">
					<div className="flex items-center gap-2">
						<span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
							D
						</span>
						<span className="text-sm font-semibold">Dawn Studio</span>
					</div>
					<div className="text-right">
						<p className="text-[0.625rem] tracking-[0.18em] text-[#6b6f76] uppercase">Invoice</p>
						<p className="h-5 font-mono text-sm font-semibold">
							{stage.step === 0 ? (
								<span className="text-[#9a9ea6]">Draft</span>
							) : (
								<Scramble text={NUMBER} />
							)}
						</p>
					</div>
				</div>

				<div className="mt-5 grid grid-cols-3 gap-3 rounded-md bg-[#1c1d1f] p-3.5 text-white">
					<div>
						<p className="text-[0.625rem] tracking-wider text-white/60 uppercase">Amount due</p>
						<p className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">{money(due)}</p>
					</div>
					<div>
						<p className="text-[0.625rem] tracking-wider text-white/60 uppercase">Due</p>
						<p className="mt-0.5 text-sm">Dec 10</p>
					</div>
					<div>
						<p className="text-[0.625rem] tracking-wider text-white/60 uppercase">Bill to</p>
						<p className="mt-0.5 truncate text-sm">Nordlys AS</p>
					</div>
				</div>

				<div className="mt-5 grid grid-cols-[1fr_auto_auto] gap-x-5 border-b border-[#e6e7ea] pb-2 text-[0.625rem] tracking-wider text-[#6b6f76] uppercase">
					<span>Description</span>
					<span className="text-right">Qty</span>
					<span className="w-16 text-right">Amount</span>
				</div>
				<ul className="min-h-[7.25rem]">
					<AnimatePresence initial={false}>
						{LINES.slice(0, stage.lines).map((line) => (
							<motion.li
								key={line.description}
								initial={{ opacity: 0, y: -6, backgroundColor: "rgba(110,86,207,0.16)" }}
								animate={{ opacity: 1, y: 0, backgroundColor: "rgba(110,86,207,0)" }}
								exit={{ opacity: 0, x: 12 }}
								transition={{ ...transitions.smooth, backgroundColor: { duration: 1.2 } }}
								className="grid grid-cols-[1fr_auto_auto] gap-x-5 border-b border-[#eeeff1] py-2.5 text-sm"
							>
								<motion.span
									initial={{ clipPath: "inset(0 100% 0 0)" }}
									animate={{ clipPath: "inset(0 0% 0 0)" }}
									transition={{ duration: 0.5, ease: "linear" }}
									className="truncate"
								>
									{line.description}
								</motion.span>
								<span className="text-right text-[#6b6f76] tabular-nums">{line.qty}</span>
								<span className="w-16 text-right tabular-nums">{money(line.amount, "EUR", 0)}</span>
							</motion.li>
						))}
					</AnimatePresence>
				</ul>
				<div className="mt-4 flex items-end justify-between gap-4">
					<StatusBadge status={status} className="[&>span:last-child]:text-[#6b6f76]" />
					<div className="text-right">
						<p className="text-xs text-[#6b6f76]">Total</p>
						<p className="text-2xl font-semibold tracking-tight tabular-nums">{money(total)}</p>
					</div>
				</div>

				<AnimatePresence>
					{stage.step >= 4 ? <Stamp key="stamp" reduced={!!reduced} /> : null}
				</AnimatePresence>
			</div>
		</div>
	);
}

/** "PAID", slammed onto the page, with a burst of confetti. */
function Stamp({ reduced }: { reduced: boolean }) {
	return (
		<motion.div
			className="pointer-events-none absolute bottom-[28%] left-[9%]"
			initial={reduced ? false : { opacity: 0, scale: 2.4, rotate: -24 }}
			animate={{ opacity: 1, scale: 1, rotate: -11 }}
			exit={{ opacity: 0, scale: 0.8 }}
			transition={{ type: "spring", stiffness: 520, damping: 18 }}
		>
			{reduced ? null : <Burst />}
			<span className="relative block rounded-md border-[3px] border-[#0d9b62] px-3.5 py-1 text-2xl font-bold tracking-[0.2em] text-[#0d9b62]">
				PAID
			</span>
		</motion.div>
	);
}

const BURST_COLORS = ["var(--primary)", "#0d9b62", "var(--brand-ink)", "#1c1d1f", "#f5b900"];

function Burst() {
	const pieces = useMemo(
		() =>
			Array.from({ length: 28 }, (_, index) => {
				const angle = (index / 28) * Math.PI * 2 + Math.random() * 0.4;
				const distance = 70 + Math.random() * 120;
				return {
					x: Math.cos(angle) * distance,
					y: Math.sin(angle) * distance,
					rotate: (Math.random() - 0.5) * 540,
					color: BURST_COLORS[index % BURST_COLORS.length],
					wide: index % 3 === 0,
					delay: 0.08 + Math.random() * 0.06,
				};
			}),
		[],
	);
	return (
		<span aria-hidden="true" className="absolute top-1/2 left-1/2">
			{pieces.map((piece, index) => (
				<motion.span
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed set of pieces
					key={index}
					className="absolute block rounded-[1px]"
					style={{
						width: piece.wide ? 10 : 6,
						height: piece.wide ? 3 : 6,
						backgroundColor: piece.color,
					}}
					initial={{ x: 0, y: 0, opacity: 1, scale: 0, rotate: 0 }}
					animate={{
						x: piece.x,
						y: [0, piece.y, piece.y + 60],
						opacity: [1, 1, 0],
						scale: 1,
						rotate: piece.rotate,
					}}
					transition={{ duration: 1.3, delay: piece.delay, ease: [0.22, 1, 0.36, 1] }}
				/>
			))}
		</span>
	);
}

/** Text that decodes itself out of random characters, left to right. */
function Scramble({ text }: { text: string }) {
	const reduced = useReducedMotion();
	const [output, setOutput] = useState(reduced ? text : text.replace(/[^-]/g, "·"));
	useEffect(() => {
		if (reduced) return;
		const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
		let frame = 0;
		const timer = setInterval(() => {
			frame += 1;
			const shown = Math.floor(frame / 2);
			setOutput(
				[...text]
					.map((char, index) =>
						index < shown || char === "-" ? char : chars[Math.floor(Math.random() * chars.length)],
					)
					.join(""),
			);
			if (shown >= text.length) clearInterval(timer);
		}, 32);
		return () => clearInterval(timer);
	}, [text, reduced]);
	return <span className="text-[#1c1d1f]">{output}</span>;
}

/** What happens around the page at each step, as small floating cards. */
function Notes({ stage }: { stage: Stage }) {
	return (
		<>
			<Note show={stage.step === 0 && stage.lines > 0} className="-top-4 -left-2 sm:-left-8">
				<span className="size-1.5 animate-pulse rounded-full bg-primary" /> Saved
			</Note>
			<Note show={stage.step === 1} className="-top-4 right-2 sm:-right-8">
				<Lock className="size-3.5 text-brand-ink" /> Issued as {NUMBER} · locked
			</Note>
			<Note
				show={stage.step === 2}
				className="-bottom-6 -left-1 sm:-left-12"
				from={{ x: -30, y: 20 }}
			>
				<EmailCard />
			</Note>
			<Note
				show={stage.step >= 3}
				className="right-2 -bottom-24 sm:top-[36%] sm:-right-24 sm:bottom-auto"
				from={{ x: 30, y: 0 }}
				bare
			>
				<PaymentsCard count={stage.payments} />
			</Note>
		</>
	);
}

function EmailCard() {
	const [delivered, setDelivered] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setDelivered(true), 1100);
		return () => clearTimeout(timer);
	}, []);
	return (
		<span className="flex items-center gap-3">
			<span className="icon-chip size-8 text-brand-ink">
				<Mail />
			</span>
			<span className="flex flex-col gap-0.5">
				<span className="font-medium text-foreground">To faktura@nordlys.no</span>
				<span className="text-muted-foreground">{NUMBER}.pdf · Pay online link</span>
			</span>
			<AnimatePresence mode="wait" initial={false}>
				{delivered ? (
					<motion.span
						key="done"
						initial={{ opacity: 0, scale: 0.6 }}
						animate={{ opacity: 1, scale: 1 }}
						transition={transitions.snappy}
						className="ml-1 inline-flex items-center gap-1 text-success"
					>
						<CircleCheck className="size-3.5" /> Sent
					</motion.span>
				) : (
					<motion.span
						key="sending"
						exit={{ opacity: 0 }}
						className="ml-1 inline-flex items-center gap-1 text-muted-foreground"
					>
						<Send className="size-3.5 animate-pulse" /> Sending
					</motion.span>
				)}
			</AnimatePresence>
		</span>
	);
}

function PaymentsCard({ count }: { count: number }) {
	const paid = PAYMENTS.slice(0, count).reduce((sum, payment) => sum + payment.amount, 0);
	return (
		<div className="w-56 rounded-lg border bg-popover/95 p-3 text-xs shadow-xl backdrop-blur-xl">
			<div className="flex items-center justify-between">
				<span className="font-medium">Payments</span>
				<span className="text-muted-foreground tabular-nums">
					{Math.round((paid / TOTAL) * 100)}%
				</span>
			</div>
			<span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted">
				<motion.span
					className="block h-full origin-left rounded-full bg-success"
					initial={false}
					animate={{ scaleX: paid / TOTAL }}
					transition={transitions.smooth}
				/>
			</span>
			<ul className="mt-2 flex min-h-[3.75rem] flex-col">
				<AnimatePresence initial={false}>
					{PAYMENTS.slice(0, count).map((payment) => (
						<motion.li
							key={payment.date}
							initial={{ opacity: 0, height: 0 }}
							animate={{ opacity: 1, height: "auto" }}
							exit={{ opacity: 0, height: 0 }}
							transition={transitions.smooth}
							className="overflow-hidden"
						>
							<span className="flex items-center gap-2 py-1">
								<payment.icon className="size-3.5 text-muted-foreground" />
								<span className="flex-1 text-muted-foreground">
									{payment.date} · {payment.method}
								</span>
								<span className="tabular-nums">{money(payment.amount, "EUR", 0)}</span>
							</span>
						</motion.li>
					))}
				</AnimatePresence>
				{count === 0 ? (
					<li className="py-1 text-muted-foreground">Waiting for the first payment…</li>
				) : null}
			</ul>
		</div>
	);
}

function Note({
	show,
	className,
	from = { x: 0, y: 10 },
	bare = false,
	children,
}: {
	show: boolean;
	className?: string;
	from?: { x: number; y: number };
	/** The child brings its own card. */
	bare?: boolean;
	children: ReactNode;
}) {
	return (
		<AnimatePresence>
			{show ? (
				<motion.div
					initial={{ opacity: 0, scale: 0.9, ...from }}
					animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
					exit={{ opacity: 0, scale: 0.95, y: -8 }}
					transition={transitions.smooth}
					className={cn(
						"absolute z-10",
						!bare &&
							"flex items-center gap-2 rounded-lg border bg-popover/95 px-3 py-2 text-xs whitespace-nowrap shadow-xl backdrop-blur-xl",
						className,
					)}
				>
					{children}
				</motion.div>
			) : null}
		</AnimatePresence>
	);
}
