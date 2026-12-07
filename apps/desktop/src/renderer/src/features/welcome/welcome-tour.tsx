import { Button } from "@dawnstudio/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@dawnstudio/ui/components/field";
import { Input } from "@dawnstudio/ui/components/input";
import { Kbd } from "@dawnstudio/ui/components/kbd";
import { Spinner } from "@dawnstudio/ui/components/spinner";
import { cn } from "@dawnstudio/ui/lib/utils";
import { transitions } from "@dawnstudio/ui/motion";
import { useQueryClient } from "@tanstack/react-query";
import {
	ArrowLeft,
	ArrowLeftRight,
	ArrowRight,
	BarChart3,
	Building2,
	CircleCheck,
	Command,
	DatabaseBackup,
	FileText,
	HardDrive,
	Layers,
	type LucideIcon,
	Package,
	PenLine,
	Send,
	Sparkles,
	Trash2,
	Users,
} from "lucide-react";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { useEffect, useId, useState } from "react";
import { showSaveError } from "../../lib/forms";
import { rpc } from "../../lib/rpc";

const MOD = window.api.platform === "darwin" ? "⌘" : "Ctrl";

interface Point {
	/** An icon, or the keys of a shortcut. */
	icon: LucideIcon | string;
	title: string;
	text: string;
}

interface Step {
	icon: LucideIcon;
	title: string;
	lead: string;
	points: Point[];
}

/** What the app is and how it works, before anything is set up. The last step creates a workspace. */
const STEPS: Step[] = [
	{
		icon: Sparkles,
		title: "Welcome to Invoicing",
		lead: "Invoices, clients and payments for your business, kept on your computer. Here's a one-minute look at how it works.",
		points: [
			{
				icon: HardDrive,
				title: "Your data stays here",
				text: "Everything is stored on this computer, not in someone else's cloud, and works offline.",
			},
			{
				icon: DatabaseBackup,
				title: "Backed up for you",
				text: "A backup every day and when you quit after changes. Export or restore one from Settings → Data.",
			},
		],
	},
	{
		icon: Layers,
		title: "A workspace is one business",
		lead: "It holds that business's details, clients, invoices and numbering. Most people only ever need one.",
		points: [
			{
				icon: Building2,
				title: "One per business",
				text: "Freelancing on the side and running a studio? Give each its own workspace so nothing mixes.",
			},
			{
				icon: ArrowLeftRight,
				title: "Switch any time",
				text: "Add and switch workspaces from the menu at the top of the sidebar.",
			},
			{
				icon: Trash2,
				title: "Start over cleanly",
				text: "Deleting a workspace in Settings → General moves all of its data to the Trash.",
			},
		],
	},
	{
		icon: Users,
		title: "Clients and items",
		lead: "Add who you bill and what you sell once. Every invoice picks them up, so you never type them twice.",
		points: [
			{
				icon: Users,
				title: "Clients",
				text: "Addresses, tax numbers and contacts. Bring an existing list over from a CSV file.",
			},
			{
				icon: Package,
				title: "Items",
				text: "Your usual services and products with their price and unit, ready to drop onto a line.",
			},
		],
	},
	{
		icon: FileText,
		title: "From draft to paid",
		lead: "Drafts save as you type. Issuing one gives it its number and locks it, ready to send.",
		points: [
			{
				icon: PenLine,
				title: "Draft",
				text: "Pick a client, add lines and see tax and totals update as you go.",
			},
			{
				icon: Send,
				title: "Issue and send",
				text: "Save a PDF, print it, or email it from the app once your email is connected.",
			},
			{
				icon: CircleCheck,
				title: "Get paid",
				text: "Record payments, partial ones too, or add a payment link so clients can pay online.",
			},
		],
	},
	{
		icon: Command,
		title: "Find your way fast",
		lead: "The keyboard gets you anywhere, and an assistant can do the looking up for you.",
		points: [
			{
				icon: `${MOD} K`,
				title: "Command palette",
				text: "Jump to any client, invoice, screen or setting.",
			},
			{
				icon: `${MOD} J`,
				title: "Assistant",
				text: "Ask about your numbers or have it draft an invoice, using your ChatGPT or OpenRouter account. You approve every change.",
			},
			{
				icon: BarChart3,
				title: "Dashboard and reports",
				text: "See what's outstanding and overdue, and export a period as CSV for your accountant.",
			},
		],
	},
];

const TOTAL = STEPS.length + 1;

const slide: Variants = {
	enter: (direction: number) => ({ opacity: 0, x: direction * 24 }),
	center: { opacity: 1, x: 0, transition: transitions.smooth },
	exit: (direction: number) => ({
		opacity: 0,
		x: direction * -24,
		transition: { duration: 0.12 },
	}),
};

/** Inside a step: its parts follow one another in. */
const sequence: Variants = { enter: {}, center: { transition: { staggerChildren: 0.05 } } };

const item: Variants = {
	enter: { opacity: 0, y: 8 },
	center: { opacity: 1, y: 0, transition: transitions.smooth },
};

export function WelcomeTour() {
	const [[index, direction], setPosition] = useState<[number, number]>([0, 1]);
	const isLast = index === TOTAL - 1;
	const go = (next: number) => {
		if (next < 0 || next >= TOTAL || next === index) return;
		setPosition([next, next > index ? 1 : -1]);
	};

	// Arrow keys page through the tour, except while typing the workspace name.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, [contenteditable]")) return;
			if (event.key === "ArrowRight") go(index + 1);
			if (event.key === "ArrowLeft") go(index - 1);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	return (
		<div className="flex h-full flex-col overflow-hidden bg-background">
			<div className="app-drag flex h-13 shrink-0 items-center justify-end px-4">
				{isLast ? null : (
					<Button
						variant="ghost"
						size="sm"
						className="app-no-drag text-muted-foreground"
						onClick={() => go(TOTAL - 1)}
					>
						Skip intro
					</Button>
				)}
			</div>

			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-6 py-8">
					<Progress index={index} onSelect={go} />
					<AnimatePresence mode="wait" custom={direction}>
						<motion.div
							key={index}
							custom={direction}
							variants={slide}
							initial="enter"
							animate="center"
							exit="exit"
						>
							{isLast ? <CreateStep /> : <TourStep step={STEPS[index] as Step} />}
						</motion.div>
					</AnimatePresence>
				</div>
			</div>

			<div className="mx-auto flex w-full max-w-xl shrink-0 items-center justify-between gap-3 px-6 pt-2 pb-8">
				<Button
					variant="ghost"
					onClick={() => go(index - 1)}
					className={cn(index === 0 && "invisible")}
				>
					<ArrowLeft />
					Back
				</Button>
				{isLast ? null : (
					<Button onClick={() => go(index + 1)} autoFocus>
						{index === TOTAL - 2 ? "Create your workspace" : "Continue"}
						<ArrowRight />
					</Button>
				)}
			</div>
		</div>
	);
}

/** One segment per step; each jumps straight to its step. */
function Progress({ index, onSelect }: { index: number; onSelect: (index: number) => void }) {
	return (
		<div className="mb-10 flex items-center gap-1.5">
			{Array.from({ length: TOTAL }, (_, i) => (
				<button
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed list of steps
					key={i}
					type="button"
					aria-label={`Step ${i + 1} of ${TOTAL}`}
					aria-current={i === index ? "step" : undefined}
					onClick={() => onSelect(i)}
					className="group h-4 flex-1 cursor-pointer"
				>
					<span
						className={cn(
							"block h-1 rounded-full bg-muted transition-colors group-hover:bg-muted-foreground/30",
							i <= index && "bg-primary group-hover:bg-primary",
						)}
					/>
				</button>
			))}
		</div>
	);
}

function StepHeader({ icon: Icon, title, lead }: Omit<Step, "points">) {
	return (
		<>
			<motion.div variants={item} className="icon-chip mb-6 size-12 rounded-xl text-foreground/75">
				<Icon className="size-6" />
			</motion.div>
			<motion.h1 variants={item} className="text-4xl font-medium tracking-tight">
				{title}
			</motion.h1>
			<motion.p variants={item} className="mt-3 text-lg text-muted-foreground">
				{lead}
			</motion.p>
		</>
	);
}

function TourStep({ step }: { step: Step }) {
	return (
		<motion.div variants={sequence}>
			<StepHeader {...step} />
			<ul className="mt-8 flex flex-col gap-5">
				{step.points.map((point) => (
					<motion.li key={point.title} variants={item} className="flex gap-4">
						<div className="flex h-6 w-12 shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-5">
							{typeof point.icon === "string" ? <Kbd>{point.icon}</Kbd> : <point.icon />}
						</div>
						<div className="flex flex-col gap-0.5">
							<span className="font-medium">{point.title}</span>
							<span className="text-sm text-muted-foreground">{point.text}</span>
						</div>
					</motion.li>
				))}
			</ul>
		</motion.div>
	);
}

/** The last step: name the first workspace. Business details for invoices come right after. */
function CreateStep() {
	const id = useId();
	const queryClient = useQueryClient();
	const [name, setName] = useState("");
	const [pending, setPending] = useState(false);
	const trimmed = name.trim();

	const create = async () => {
		setPending(true);
		try {
			await rpc("workspaces.create", { name: trimmed });
			// The welcome screen sees the new workspace and moves on to business setup.
			await queryClient.invalidateQueries();
		} catch (error) {
			showSaveError(error);
			setPending(false);
		}
	};

	return (
		<motion.div variants={sequence}>
			<StepHeader
				icon={Building2}
				title="Create your workspace"
				lead="Name the business you'll invoice from first. You can add others later."
			/>
			<motion.form
				variants={item}
				className="mt-8 flex flex-col gap-5"
				onSubmit={(event) => {
					event.preventDefault();
					if (trimmed && !pending) void create();
				}}
			>
				<Field>
					<FieldLabel htmlFor={id}>Workspace name</FieldLabel>
					<Input
						id={id}
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="e.g. Personal, Dawn Studio"
						maxLength={60}
						autoFocus
					/>
					<FieldDescription>
						Only shown in the app. Next, you'll add the business details printed on your invoices.
					</FieldDescription>
				</Field>
				<Button type="submit" size="lg" disabled={!trimmed || pending} className="self-start">
					{pending ? <Spinner /> : null}
					Create workspace
				</Button>
			</motion.form>
		</motion.div>
	);
}
