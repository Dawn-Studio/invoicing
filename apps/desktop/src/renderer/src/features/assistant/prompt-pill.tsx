import { Tooltip, TooltipContent, TooltipTrigger } from "@dawnstudio/ui/components/tooltip";
import { useAppHotkeys } from "@tanstack/react-hotkeys";
import { PanelRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Shortcut } from "../../components/shortcut";
import { assistantPanel, useAssistantPanel, useAssistantStatus } from "../../lib/assistant";
import { Composer } from "./composer";

/** What the resting pill suggests, one at a time. The first is the plain invitation. */
const HINTS = [
	"Ask the assistant…",
	"Invoice my last client again",
	"Who owes me money?",
	"Turn a timesheet into an invoice",
	"Draft a reminder for overdue invoices",
];

const noop = () => {};

/** Where the pill's menus and pickers render, outside it. */
const PORTALS = "[data-radix-popper-content-wrapper],[role=dialog],[role=menu],[role=listbox]";

/**
 * The assistant's prompt, floating at the bottom of every screen while its panel is closed.
 * At rest a single line in a pill; typing grows it into the full prompt box. Sending opens
 * the panel on the right, where the conversation carries on, and the pill steps aside.
 */
export function PromptPill() {
	const { open } = useAssistantPanel();
	const { data: status } = useAssistantStatus();
	const visible = !open && status?.enabled !== false;
	return (
		<div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4">
			<AnimatePresence>{visible ? <Pill key="pill" /> : null}</AnimatePresence>
		</div>
	);
}

function Pill() {
	const reduced = useReducedMotion();
	const [expanded, setExpanded] = useState(false);
	// Clicked into: grown, until a click lands elsewhere (menus it opened don't count) or Esc.
	const [engaged, setEngaged] = useState(false);
	const pill = useRef<HTMLDivElement>(null);
	const content = useRef<HTMLDivElement>(null);
	const height = useHeight(content);

	useEffect(() => {
		if (!engaged) return;
		const onPointerDown = (event: PointerEvent) => {
			if (!(event.target instanceof Element)) return;
			if (pill.current?.contains(event.target) || event.target.closest(PORTALS)) return;
			setEngaged(false);
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		return () => document.removeEventListener("pointerdown", onPointerDown, true);
	}, [engaged]);

	return (
		<motion.div
			initial={reduced ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.92, filter: "blur(10px)" }}
			animate={{
				opacity: 1,
				x: 0,
				y: 0,
				scale: 1,
				filter: "blur(0px)",
				// A lingering filter would flatten the frosted backdrop.
				transitionEnd: { filter: "none" },
			}}
			exit={
				reduced
					? { opacity: 0, transition: { duration: 0.15 } }
					: {
							// Off towards the panel that's opening on the right.
							opacity: 0,
							x: 96,
							y: 6,
							scale: 0.94,
							filter: "blur(8px)",
							transition: { duration: 0.28, ease: [0.4, 0, 0.2, 1] },
						}
			}
			transition={{ type: "spring", stiffness: 340, damping: 28, mass: 0.9, delay: 0.08 }}
			data-expanded={expanded || undefined}
			data-focused={engaged || undefined}
			ref={pill}
			onFocus={(event) => {
				if (event.target instanceof HTMLTextAreaElement) setEngaged(true);
			}}
			onBlur={(event) => {
				// Tabbing away collapses it; focus moving into its own menus doesn't.
				const next = event.relatedTarget;
				if (next && !event.currentTarget.contains(next) && !next.closest(PORTALS)) {
					setEngaged(false);
				}
			}}
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.defaultPrevented) setEngaged(false);
			}}
			onPointerDown={(event) => {
				// Anywhere on the pill, not just the text, puts the cursor in it.
				if (event.target instanceof Element && !event.target.closest("button,textarea")) {
					event.preventDefault();
					pill.current?.querySelector("textarea")?.focus();
				}
			}}
			className="prompt-pill pointer-events-auto relative w-full"
		>
			<motion.div
				initial={false}
				animate={{ height: height ?? "auto" }}
				transition={
					reduced ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 44, mass: 0.8 }
				}
				className="overflow-hidden rounded-[inherit]"
			>
				<div ref={content}>
					<Composer
						variant="pill"
						status="ready"
						draft={null}
						onDraftUsed={noop}
						onStop={noop}
						onSend={(message) => assistantPanel.send(message)}
						open={engaged}
						onExpandedChange={setExpanded}
						autoFocus={false}
						trailing={<OpenPanel />}
						placeholder={expanded ? "Ask anything… (@ to mention, ⇧↩ for a new line)" : <Hints />}
						className="bg-transparent"
						textareaClassName="py-3.5 pr-4 pl-5 text-[0.9375rem] leading-6 md:text-[0.9375rem] md:leading-6"
						collapsedTextareaClassName="pr-28"
						expandedTextareaClassName="min-h-24"
					/>
				</div>
			</motion.div>
		</motion.div>
	);
}

/** The resting pill's end: open the panel without typing (history, settings), ⌘J. */
function OpenPanel() {
	const hotkeys = useAppHotkeys();
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					aria-label="Open the assistant"
					onClick={() => assistantPanel.show()}
					className="flex h-7 items-center gap-1.5 rounded-full pr-1.5 pl-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				>
					<PanelRight className="size-3.5" />
					<Shortcut hotkey={hotkeys["assistant.toggle"].hotkey} />
				</button>
			</TooltipTrigger>
			<TooltipContent>Open the assistant</TooltipContent>
		</Tooltip>
	);
}

/** Cycles through what you could ask, each line rising in as the last one leaves. */
function Hints() {
	const reduced = useReducedMotion();
	const [index, setIndex] = useState(0);
	useEffect(() => {
		if (reduced) return;
		// The invitation lingers; the examples move along a little quicker.
		const timer = setTimeout(
			() => setIndex((i) => (i + 1) % HINTS.length),
			index === 0 ? 5200 : 3400,
		);
		return () => clearTimeout(timer);
	}, [index, reduced]);

	return (
		<span
			aria-hidden
			className="pointer-events-none absolute inset-y-0 right-28 left-5 flex items-center overflow-hidden text-[0.9375rem] text-muted-foreground"
		>
			<AnimatePresence mode="popLayout" initial={false}>
				<motion.span
					key={index}
					initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
					animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
					exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
					transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
					className="block truncate whitespace-nowrap"
				>
					{HINTS[index]}
				</motion.span>
			</AnimatePresence>
		</span>
	);
}

/** An element's height, kept up to date, so its parent can animate to it. */
function useHeight(ref: React.RefObject<HTMLElement | null>) {
	const [height, setHeight] = useState<number | null>(null);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		setHeight(element.offsetHeight);
		const observer = new ResizeObserver(([entry]) => {
			const size = entry?.borderBoxSize?.[0]?.blockSize;
			setHeight(size ?? element.offsetHeight);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [ref]);
	return height;
}
