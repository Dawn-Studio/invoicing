import { cn } from "@dawnstudio/ui/lib/utils";
import type * as React from "react";

/** A keyboard key, e.g. in a tooltip ("New invoice  C") or the shortcuts sheet. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
	return (
		<kbd
			data-slot="kbd"
			className={cn(
				"inline-flex h-[18px] min-w-[18px] items-center justify-center gap-0.5 rounded-[4px] border bg-background px-1 font-sans text-[10.5px] leading-none font-medium text-muted-foreground dark:bg-white/[0.04] in-data-[slot=tooltip-content]:border-background/15 in-data-[slot=tooltip-content]:bg-background/10 in-data-[slot=tooltip-content]:text-background/80",
				className,
			)}
			{...props}
		/>
	);
}

export { Kbd };
