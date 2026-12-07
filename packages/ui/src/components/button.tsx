import { cn } from "@dawnstudio/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

/*
 * Flat buttons: a solid primary, hairline outlines, quiet ghosts. No gradients, top highlights
 * or drop shadows. Everything presses in slightly.
 */
const buttonVariants = cva(
	"inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap outline-none select-none transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 ease-snappy active:not-disabled:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default:
					"bg-primary text-primary-foreground hover:bg-primary/88 focus-visible:ring-ring/40 [&_svg:not([class*='text-'])]:opacity-80",
				destructive:
					"bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/25",
				outline:
					"border border-border bg-background text-foreground hover:border-input hover:bg-accent/60 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] [&_svg:not([class*='text-'])]:text-muted-foreground",
				secondary:
					"bg-secondary text-secondary-foreground hover:bg-secondary/70 dark:hover:bg-white/[0.09] [&_svg:not([class*='text-'])]:text-muted-foreground",
				ghost:
					"text-foreground/90 hover:bg-accent hover:text-accent-foreground [&_svg:not([class*='text-'])]:text-muted-foreground hover:[&_svg:not([class*='text-'])]:text-foreground",
				link: "text-brand-ink underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground/60 active:scale-100",
			},
			size: {
				default: "h-8 px-3 has-[>svg]:px-2.5",
				xs: "h-6 gap-1 rounded-[5px] px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-7 gap-1.5 rounded-md px-2.5 text-[0.8125rem] has-[>svg]:px-2 [&_svg:not([class*='size-'])]:size-3.5",
				lg: "h-9 rounded-md px-4 has-[>svg]:px-3.5",
				icon: "size-8",
				"icon-xs": "size-6 rounded-[5px] [&_svg:not([class*='size-'])]:size-3.5",
				"icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-4",
				"icon-lg": "size-9",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot.Root : "button";

	return (
		<Comp
			data-slot="button"
			data-variant={variant}
			data-size={size}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
