import { Input } from "@dawnstudio/ui/components/input";
import { cn } from "@dawnstudio/ui/lib/utils";
import type { Hotkey } from "@tanstack/react-hotkeys";
import { Check, Search } from "lucide-react";
import type * as React from "react";
import { Shortcut } from "./shortcut";

/*
 * The parts of a full-width list screen (invoices, clients, items): a toolbar of tabs and
 * filters, a sticky row of column names, hairline rows edge to edge, and a quiet summary.
 * No cards around any of it, so the list reads as the page itself.
 */

/** Side padding shared by the toolbar, the column names and the rows, so columns line up. */
export const LIST_GUTTER = "px-4";

/** Tabs and filters above the list, on one line when there's room. */
export function ListToolbar({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5", LIST_GUTTER, className)}
			{...props}
		/>
	);
}

export function ListTabs<T extends string>({
	tabs,
	value,
	counts,
	onChange,
}: {
	tabs: readonly { value: T; label: string }[];
	value: T;
	counts: Record<T, number>;
	onChange: (value: T) => void;
}) {
	return (
		<div className="-ml-2 flex items-center gap-0.5 overflow-x-auto">
			{tabs.map((tab) => (
				<button
					key={tab.value}
					type="button"
					aria-pressed={value === tab.value}
					onClick={() => onChange(tab.value)}
					className={cn(
						"flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
						value === tab.value && "bg-accent font-medium text-foreground",
					)}
				>
					{tab.label}
					<span className="text-xs text-muted-foreground tabular-nums">{counts[tab.value]}</span>
				</button>
			))}
		</div>
	);
}

/** A search field without a frame: a soft fill until it has focus. */
export function ListSearch({
	ref,
	value,
	onChange,
	placeholder,
	label,
	hotkey,
	className,
}: {
	ref?: React.Ref<HTMLInputElement>;
	value: string;
	onChange: (value: string) => void;
	placeholder: string;
	label: string;
	hotkey?: Hotkey | null;
	className?: string;
}) {
	return (
		<div className={cn("relative w-64 max-w-full", className)}>
			<Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				ref={ref}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => event.key === "Escape" && event.currentTarget.blur()}
				placeholder={placeholder}
				aria-label={label}
				className={cn(
					"h-8 border-transparent bg-muted/60 pl-8 shadow-none hover:border-transparent hover:bg-muted dark:bg-muted/40",
					hotkey && "pr-9",
				)}
			/>
			{hotkey ? (
				<Shortcut
					hotkey={hotkey}
					className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
				/>
			) : null}
		</div>
	);
}

/** The column names, stuck under the title bar while the rows scroll. */
export function ListHead({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			aria-hidden
			className={cn(
				"sticky top-11 z-10 flex h-8 items-center gap-3 border-y bg-background/90 text-xs font-medium text-muted-foreground backdrop-blur-xl",
				LIST_GUTTER,
				className,
			)}
			{...props}
		/>
	);
}

/** Classes for one row: full width, a hairline below, tinted when focused or selected. */
export function listRowClass({ focused, selected }: { focused?: boolean; selected?: boolean }) {
	return cn(
		"group relative flex h-11 cursor-default items-center gap-3 border-b text-[0.9375rem] transition-colors",
		LIST_GUTTER,
		focused && "bg-accent/60",
		selected && "bg-primary/[0.06] dark:bg-primary/[0.07]",
	);
}

/** The row's checkbox: shown on hover and focus, always once anything is selected. */
export function RowCheck({
	label,
	selected,
	selecting,
	onToggle,
}: {
	label: string;
	selected: boolean;
	selecting: boolean;
	onToggle: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={selected}
			aria-label={label}
			onClick={(event) => {
				event.stopPropagation();
				onToggle();
			}}
			className={cn(
				"flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-opacity",
				selected ? "border-primary bg-primary text-primary-foreground" : "bg-background",
				!selected &&
					!selecting &&
					"opacity-0 group-hover:opacity-100 group-data-[focused]:opacity-100",
			)}
		>
			{selected ? <Check className="size-3" strokeWidth={3} /> : null}
		</button>
	);
}

/** Under the rows: how many, and any total worth knowing. */
export function ListSummary({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-xs text-muted-foreground tabular-nums",
				LIST_GUTTER,
				className,
			)}
			{...props}
		/>
	);
}

/** The floating bar of actions for the selected rows. */
export function BulkBar({ count, children }: { count: number; children: React.ReactNode }) {
	return (
		<div className="pointer-events-none sticky bottom-5 z-10 mt-4 flex justify-center">
			<div className="pointer-events-auto flex items-center gap-1 rounded-xl border bg-popover/70 p-1.5 pl-3.5 shadow-[0_12px_40px_-10px_rgb(0_0_0/0.35)] backdrop-blur-2xl backdrop-saturate-[1.8]">
				<span className="mr-2 text-sm font-medium tabular-nums">{count} selected</span>
				{children}
			</div>
		</div>
	);
}
