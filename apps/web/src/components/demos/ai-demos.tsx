import { transitions } from "@dawnstudio/ui/motion";
import {
	ArrowUp,
	AtSign,
	Check,
	CircleCheck,
	FileSpreadsheet,
	LoaderCircle,
	Paperclip,
	Route,
	Wrench,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StatusBadge } from "../app/views";
import { IntegrationMark } from "../integration-mark";
import { useTimeline, useVisible, Window } from "./shared";

/* Two chats playing themselves: the in-app assistant, and Claude through the MCP server. */

const appear = {
	initial: { opacity: 0, y: 8, filter: "blur(4px)" },
	animate: { opacity: 1, y: 0, filter: "blur(0px)" },
	exit: { opacity: 0 },
	transition: transitions.smooth,
};

function Bubble({ children }: { children: ReactNode }) {
	return (
		<motion.div {...appear} className="flex flex-col items-end gap-1.5 self-end">
			<p className="max-w-[17rem] rounded-xl rounded-br-sm bg-muted px-3.5 py-2.5 text-[0.8125rem] leading-snug">
				{children}
			</p>
		</motion.div>
	);
}

/** A tool call: spinning while it runs, ticked when done. */
function Step({ done, children }: { done: boolean; children: ReactNode }) {
	return (
		<motion.p {...appear} className="flex items-center gap-2 text-xs text-muted-foreground">
			{done ? (
				<CircleCheck className="size-3.5 text-success" />
			) : (
				<LoaderCircle className="size-3.5 animate-spin" />
			)}
			{children}
		</motion.p>
	);
}

const LINES = [
	["Design review", "12 h", "1,140.00"],
	["Frontend build", "26.5 h", "2,517.50"],
	["Project management", "4 h", "380.00"],
];

const PROVIDERS = {
	chatgpt: {
		label: "ChatGPT · your plan",
		mark: <IntegrationMark mark={{ kind: "svg", file: "openai" }} className="size-3.5" />,
	},
	openrouter: {
		label: "Claude Sonnet · OpenRouter",
		mark: <Route className="size-3.5" />,
	},
};

// user, client found, timesheet read, approval asked, approved, reply, pause
const ASSISTANT_DELAYS = [1400, 1100, 1300, 2200, 900, 3800, 600];

/**
 * The assistant turning a timesheet into a draft: it looks things up, asks before creating
 * anything, then answers. With no `provider` the model chip alternates between ChatGPT and
 * OpenRouter on each loop.
 */
export function AssistantDemo({ provider }: { provider?: keyof typeof PROVIDERS }) {
	const ref = useRef<HTMLDivElement>(null);
	const visible = useVisible(ref);
	const step = useTimeline(ASSISTANT_DELAYS, visible);
	// Each time the chat starts over, the other provider takes a turn.
	const [loop, setLoop] = useState(0);
	const previous = useRef(step);
	useEffect(() => {
		if (step < previous.current) setLoop((count) => count + 1);
		previous.current = step;
	}, [step]);
	const current = PROVIDERS[provider ?? (loop % 2 === 0 ? "chatgpt" : "openrouter")];

	return (
		<div ref={ref}>
			<Window
				title="Assistant"
				right={<span className="text-xs text-muted-foreground">Kestrel Labs</span>}
				bodyClassName="flex h-[26rem] flex-col"
			>
				<div className="flex flex-1 flex-col justify-end gap-3 overflow-hidden px-4 py-4">
					<AnimatePresence mode="popLayout">
						{step >= 0 ? (
							<Bubble key="ask">
								Invoice Kestrel Labs for November from this timesheet
								<span className="mt-2 flex items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground">
									<FileSpreadsheet className="size-3.5 text-success" />
									timesheet-november.csv
								</span>
							</Bubble>
						) : null}
						{step >= 1 ? (
							<Step key="client" done={step >= 2}>
								Found client <span className="text-foreground">Kestrel Labs</span>
							</Step>
						) : null}
						{step >= 2 ? (
							<Step key="sheet" done={step >= 3}>
								Read the timesheet · <span className="text-foreground">42.5 hours</span>
							</Step>
						) : null}
						{step >= 3 ? (
							<motion.div
								key="approve"
								{...appear}
								className="flex flex-col rounded-xl border bg-card text-xs"
							>
								<div className="flex items-center justify-between gap-2 border-b px-3 py-2">
									<span className="font-medium">Create a draft for Kestrel Labs</span>
									{step >= 4 ? (
										<StatusBadge status="draft" className="text-[11px]" />
									) : (
										<span className="text-muted-foreground">Needs your OK</span>
									)}
								</div>
								<div className="flex flex-col gap-1 px-3 py-2">
									{LINES.map(([name, qty, amount]) => (
										<p key={name} className="grid grid-cols-[1fr_auto_4.5rem] gap-3">
											<span className="truncate">{name}</span>
											<span className="text-muted-foreground tabular-nums">{qty}</span>
											<span className="text-right tabular-nums">{amount}</span>
										</p>
									))}
									<p className="mt-1 flex justify-between border-t pt-1.5 font-medium">
										<span>Total</span>
										<span className="tabular-nums">€4,037.50</span>
									</p>
								</div>
								<div className="flex justify-end gap-1.5 border-t px-3 py-2">
									{step >= 4 ? (
										<span className="inline-flex h-7 items-center gap-1 text-success">
											<Check className="size-3.5" /> Approved
										</span>
									) : (
										<>
											<span className="inline-flex h-7 items-center rounded-md border px-2.5">
												Not now
											</span>
											<span className="inline-flex h-7 items-center rounded-md bg-primary px-2.5 font-medium text-primary-foreground">
												Approve
											</span>
										</>
									)}
								</div>
							</motion.div>
						) : null}
						{step >= 5 ? (
							<motion.p
								key="reply"
								{...appear}
								className="max-w-[19rem] text-[0.8125rem] leading-snug"
							>
								Done. The draft is open in the editor: three lines, €4,037.50, due in 14 days. Issue
								it when you're ready.
							</motion.p>
						) : null}
					</AnimatePresence>
				</div>
				<div className="m-3 mt-0 flex flex-col gap-2 rounded-xl border bg-background px-3 py-2.5">
					<span className="text-[0.8125rem] text-muted-foreground">
						Ask anything, or @ to mention a client
					</span>
					<div className="flex items-center gap-1.5 text-muted-foreground">
						<Paperclip className="size-3.5" />
						<AtSign className="size-3.5" />
						<AnimatePresence mode="wait" initial={false}>
							<motion.span
								key={current.label}
								initial={{ opacity: 0, y: 4 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -4 }}
								transition={transitions.smooth}
								className="ml-1 inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[0.6875rem] text-foreground"
							>
								{current.mark}
								{current.label}
							</motion.span>
						</AnimatePresence>
						<span className="ml-auto flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
							<ArrowUp className="size-3.5" />
						</span>
					</div>
				</div>
			</Window>
		</div>
	);
}

// ask, search, create (asks), allowed, card, reply, pause
const MCP_DELAYS = [1300, 1100, 1600, 900, 1400, 3800, 600];

/** Claude creating a draft through the app's MCP server, and the invoice card it shows. */
export function McpDemo() {
	const ref = useRef<HTMLDivElement>(null);
	const visible = useVisible(ref);
	const step = useTimeline(MCP_DELAYS, visible);
	return (
		<div ref={ref}>
			<Window
				title="Claude"
				right={
					<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<span className="size-1.5 rounded-full bg-success" /> invoicing connected
					</span>
				}
				bodyClassName="flex h-[26rem] flex-col justify-end gap-3 overflow-hidden px-4 py-4"
			>
				<AnimatePresence mode="popLayout">
					{step >= 0 ? (
						<Bubble key="ask">Bill Nordlys for 12 hours of design review at €95</Bubble>
					) : null}
					{step >= 1 ? <Tool key="search" name="searchClients" done={step >= 2} /> : null}
					{step >= 2 ? (
						<Tool key="create" name="createDraftInvoice" done={step >= 3} waiting={step === 2} />
					) : null}
					{step >= 4 ? (
						<motion.div
							key="card"
							{...appear}
							className="flex flex-col overflow-hidden rounded-xl border bg-card text-xs"
						>
							<div className="flex items-center justify-between border-b px-3.5 py-2.5">
								<span className="flex items-center gap-2 font-medium">
									<img src="/favicon.svg" alt="" className="size-4" />
									Invoicing
								</span>
								<StatusBadge status="draft" className="text-[11px]" />
							</div>
							<div className="flex items-end justify-between gap-4 px-3.5 py-3">
								<div className="flex flex-col gap-0.5">
									<span className="text-muted-foreground">Nordlys AS</span>
									<span className="text-xl font-semibold tracking-tight tabular-nums">
										€1,140.00
									</span>
								</div>
								<span className="text-right text-muted-foreground">
									Design review
									<br />
									12 h × €95.00
								</span>
							</div>
							<div className="flex gap-1.5 border-t px-3.5 py-2.5">
								<span className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground">
									<Check className="size-3.5" /> Issue invoice
								</span>
								<span className="inline-flex h-7 items-center rounded-md border px-2.5">
									Edit in Invoicing
								</span>
							</div>
						</motion.div>
					) : null}
					{step >= 5 ? (
						<motion.p
							key="reply"
							{...appear}
							className="max-w-[19rem] text-[0.8125rem] leading-snug"
						>
							The draft for Nordlys AS is ready. Issue it from the card when you're happy with it.
						</motion.p>
					) : null}
				</AnimatePresence>
			</Window>
		</div>
	);
}

function Tool({ name, done, waiting }: { name: string; done: boolean; waiting?: boolean }) {
	return (
		<motion.div
			{...appear}
			className="flex items-center gap-2 self-start rounded-lg border bg-card px-2.5 py-1.5 text-xs"
		>
			<Wrench className="size-3.5 text-muted-foreground" />
			<span className="font-mono text-[0.6875rem]">
				<span className="text-muted-foreground">invoicing · </span>
				{name}
			</span>
			{waiting ? (
				<span className="ml-1 rounded-[5px] bg-primary px-1.5 py-px text-[0.6875rem] font-medium text-primary-foreground">
					Allow?
				</span>
			) : done ? (
				<CircleCheck className="size-3.5 text-success" />
			) : (
				<LoaderCircle className="size-3.5 animate-spin text-muted-foreground" />
			)}
		</motion.div>
	);
}
