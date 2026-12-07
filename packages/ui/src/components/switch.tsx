import { cn } from "@dawnstudio/ui/lib/utils";
import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

function Switch({
	className,
	size = "default",
	...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
	size?: "sm" | "default";
}) {
	return (
		<SwitchPrimitive.Root
			data-slot="switch"
			data-size={size}
			className={cn(
				"peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent p-px transition-colors duration-200 ease-snappy outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-[1.15rem] data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80",
				className,
			)}
			{...props}
		>
			<SwitchPrimitive.Thumb
				data-slot="switch-thumb"
				className={cn(
					"pointer-events-none block rounded-full bg-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.08)] ring-0 transition-transform duration-200 ease-snappy group-data-[size=default]/switch:size-[calc(1.15rem-4px)] group-data-[size=sm]/switch:size-[calc(0.875rem-4px)] data-[state=checked]:translate-x-[calc(100%-0.25px)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground",
				)}
			/>
		</SwitchPrimitive.Root>
	);
}

export { Switch };
