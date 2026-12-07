import { uuidv7 } from "@dawnstudio/core";
import { Button } from "@dawnstudio/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@dawnstudio/ui/components/field";
import { Input } from "@dawnstudio/ui/components/input";
import { Spinner } from "@dawnstudio/ui/components/spinner";
import { cn } from "@dawnstudio/ui/lib/utils";
import { slideUp, stagger, transitions } from "@dawnstudio/ui/motion";
import {
	ArrowLeft,
	ChartColumn,
	Check,
	ChevronDown,
	FileText,
	LayoutDashboard,
	type LucideIcon,
	Package,
	Settings,
	Sparkles,
	SquarePen,
	Users,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useWorkspaces } from "../../lib/queries";
import { useWorkspaceActions } from "./use-workspace-actions";
import { WorkspaceAvatar } from "./workspace-avatar";

const PLACEHOLDER_NAME = "New workspace";

/**
 * Its own screen rather than a dialog: name the workspace on the left and see, on the right,
 * how it will sit in the sidebar and among the other workspaces.
 */
export function CreateWorkspacePage() {
	const id = useId();
	const navigate = useNavigate();
	const location = useLocation();
	const actions = useWorkspaceActions();
	// Chosen up front so the preview's initials colour is the one the workspace ends up with.
	const [workspaceId] = useState(() => uuidv7());
	const [name, setName] = useState("");
	const trimmed = name.trim();

	// Back where the user came from; straight to the app when this was the first screen.
	const cancel = () => (location.key === "default" ? navigate("/") : navigate(-1));

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !event.defaultPrevented && !actions.pending) cancel();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	return (
		<div className="grid h-full bg-background md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
			<div className="flex min-h-0 flex-col">
				<div className="app-drag flex h-13 shrink-0 items-center px-4 in-data-[platform=darwin]:pl-22">
					<Button
						variant="ghost"
						size="sm"
						className="app-no-drag text-muted-foreground"
						onClick={cancel}
						disabled={actions.pending}
					>
						<ArrowLeft />
						Back
					</Button>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto">
					<motion.form
						variants={stagger(0.05)}
						initial="hidden"
						animate="visible"
						onSubmit={(event) => {
							event.preventDefault();
							if (trimmed && !actions.pending) void actions.create(trimmed, workspaceId);
						}}
						className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-8 px-6 py-8"
					>
						<motion.div variants={slideUp} className="flex flex-col gap-3">
							<h1 className="text-4xl font-medium tracking-tight">Create a workspace</h1>
							<p className="text-lg text-muted-foreground">
								A separate business with its own details, clients, invoices and numbering, such as
								your personal freelancing and your company.
							</p>
						</motion.div>
						<motion.div variants={slideUp}>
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
									Only shown in the app. Next, you'll add the business details printed on your
									invoices. An avatar can be added in Settings.
								</FieldDescription>
							</Field>
						</motion.div>
						<motion.div variants={slideUp} className="flex items-center gap-2">
							<Button type="submit" size="lg" disabled={!trimmed || actions.pending}>
								{actions.pending ? <Spinner /> : null}
								Create workspace
							</Button>
							<Button
								type="button"
								size="lg"
								variant="ghost"
								onClick={cancel}
								disabled={actions.pending}
							>
								Cancel
							</Button>
						</motion.div>
					</motion.form>
				</div>
			</div>

			<WorkspacePreview id={workspaceId} name={trimmed} />
		</div>
	);
}

const overview: { label: string; icon: LucideIcon }[] = [
	{ label: "Dashboard", icon: LayoutDashboard },
	{ label: "Reports", icon: ChartColumn },
];
const billing: { label: string; icon: LucideIcon }[] = [
	{ label: "Invoices", icon: FileText },
	{ label: "Clients", icon: Users },
	{ label: "Items", icon: Package },
];

/** A scaled-down app window: the new workspace in the sidebar, and the workspace menu open. */
function WorkspacePreview({ id, name }: { id: string; name: string }) {
	const { data } = useWorkspaces();
	const others = data?.workspaces ?? [];
	const shown = name || PLACEHOLDER_NAME;

	return (
		<div
			aria-hidden
			className="app-drag relative hidden min-h-0 select-none overflow-hidden border-l bg-sidebar md:flex md:items-center md:justify-center"
		>
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_60%)]" />
			<motion.div
				initial={{ opacity: 0, y: 16, scale: 0.98 }}
				animate={{ opacity: 1, y: 0, scale: 1 }}
				transition={{ ...transitions.smooth, delay: 0.1 }}
				className="relative w-[min(42rem,85%)]"
			>
				<span className="mb-3 block text-xs font-medium text-muted-foreground">Preview</span>
				<div className="flex h-[26rem] overflow-hidden rounded-xl border bg-background shadow-xl shadow-black/5">
					{/* Sidebar */}
					<div className="flex w-52 shrink-0 flex-col gap-3 border-r bg-sidebar px-2 pt-3 pb-2 text-[0.8125rem]">
						<div className="flex gap-1.5 px-1">
							<span className="size-2.5 rounded-full bg-[#ff5f57]" />
							<span className="size-2.5 rounded-full bg-[#febc2e]" />
							<span className="size-2.5 rounded-full bg-[#28c840]" />
						</div>
						<div className="flex items-center gap-1">
							<div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-sidebar-accent px-1.5 py-1 font-semibold">
								<WorkspaceAvatar id={id} name={shown} className="size-4.5 text-[9px]" />
								<span className={cn("truncate", !name && "text-muted-foreground")}>{shown}</span>
								<ChevronDown className="size-3 shrink-0 text-muted-foreground" />
							</div>
							<Sparkles className="size-3.5 shrink-0 text-muted-foreground" />
							<SquarePen className="size-3.5 shrink-0 text-muted-foreground" />
						</div>
						<NavGroup items={overview} active="Dashboard" />
						<NavGroup label="Billing" items={billing} />
						<div className="mt-auto">
							<NavGroup items={[{ label: "Settings", icon: Settings }]} />
						</div>
					</div>
					{/* Main area: an empty workspace's dashboard, the assistant's pill at the bottom */}
					<div className="relative flex min-w-0 flex-1 flex-col">
						<div className="h-8 border-b" />
						<div className="flex flex-1 flex-col gap-3 p-5">
							<span className="truncate text-base font-medium tracking-tight">
								Welcome to {shown}
							</span>
							<div className="h-2 w-3/4 rounded-full bg-muted" />
							<div className="h-2 w-1/2 rounded-full bg-muted" />
							<div className="mt-3 grid grid-cols-2 gap-2">
								{[0, 1, 2, 3].map((i) => (
									<div key={i} className="flex h-14 flex-col gap-1.5 rounded-lg border p-2.5">
										<div className="h-1.5 w-1/2 rounded-full bg-muted" />
										<div className="h-2.5 w-2/3 rounded-full bg-muted-foreground/15" />
									</div>
								))}
							</div>
						</div>
						<div className="absolute inset-x-0 bottom-3 mx-auto flex h-6 w-fit items-center gap-1.5 rounded-full border bg-background px-2.5 text-[0.6875rem] text-muted-foreground shadow-sm">
							Ask the assistant…
						</div>
					</div>
				</div>

				{/* The workspace menu, with the new one added and selected, floating off the corner */}
				<div className="absolute -right-8 -bottom-10 w-56 rounded-lg border bg-popover p-1 text-[0.8125rem] text-popover-foreground shadow-lg">
					<div className="px-2 py-1 text-[0.6875rem] text-muted-foreground">Workspaces</div>
					{others.map((workspace) => (
						<div key={workspace.id} className="flex items-center gap-2 rounded-md px-2 py-1">
							<WorkspaceAvatar
								id={workspace.id}
								name={workspace.name}
								avatarFile={workspace.avatarFile}
								className="size-4.5 text-[9px]"
							/>
							<span className="flex-1 truncate">{workspace.name}</span>
						</div>
					))}
					<motion.div
						layout
						className="flex items-center gap-2 rounded-md bg-accent px-2 py-1 text-accent-foreground"
					>
						<WorkspaceAvatar id={id} name={shown} className="size-4.5 text-[9px]" />
						<span className={cn("flex-1 truncate", !name && "text-muted-foreground")}>{shown}</span>
						<Check className="size-3.5 text-muted-foreground" />
					</motion.div>
				</div>
			</motion.div>
		</div>
	);
}

function NavGroup({
	label,
	items,
	active,
}: {
	label?: string;
	items: { label: string; icon: LucideIcon }[];
	active?: string;
}) {
	return (
		<div className="flex flex-col gap-0.5">
			{label ? (
				<span className="px-2 py-0.5 text-[0.6875rem] text-muted-foreground">{label}</span>
			) : null}
			{items.map(({ label: itemLabel, icon: Icon }) => (
				<div
					key={itemLabel}
					className={cn(
						"flex items-center gap-2 rounded-md px-2 py-1 text-sidebar-foreground/85",
						itemLabel === active && "bg-sidebar-active font-medium",
					)}
				>
					<Icon
						className={cn(
							"size-3.5 text-muted-foreground",
							itemLabel === active && "text-brand-ink",
						)}
					/>
					{itemLabel}
				</div>
			))}
		</div>
	);
}
