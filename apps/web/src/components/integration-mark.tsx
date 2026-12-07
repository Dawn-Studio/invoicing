import { cn } from "@dawnstudio/ui/lib/utils";
import { Inbox, Mail, Route } from "lucide-react";
import type { Mark } from "../integrations";

/** The SVG marks, inlined so single-colour ones take the text colour (or the brand's). */
const SVGS = import.meta.glob<string>("../assets/integrations/*.svg", {
	eager: true,
	query: "?raw",
	import: "default",
});
const ICONS = { mail: Mail, inbox: Inbox, route: Route } as const;

/** A service's mark at the size of its box; full-colour marks keep their own colours. */
export function IntegrationMark({ mark, className }: { mark: Mark; className?: string }) {
	const style = mark.color ? { color: mark.color } : undefined;
	if (mark.kind === "icon") {
		const Icon = ICONS[mark.icon];
		return (
			<Icon
				aria-hidden="true"
				strokeWidth={1.75}
				className={cn("size-5", className)}
				style={style}
			/>
		);
	}
	const svg = SVGS[`../assets/integrations/${mark.file}.svg`] ?? "";
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex size-5 shrink-0 [&_svg]:size-full [&_svg]:fill-current [&_title]:hidden",
				className,
			)}
			style={style}
			// biome-ignore lint/security/noDangerouslySetInnerHtml: our own SVG files, inlined at build time
			dangerouslySetInnerHTML={{ __html: svg }}
		/>
	);
}

/** The mark on a flat, framed tile, for cards and page headers. */
export function IntegrationTile({
	mark,
	size = "md",
	className,
}: {
	mark: Mark;
	size?: "sm" | "md" | "lg";
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center justify-center border bg-card text-foreground",
				size === "sm" && "size-8 rounded-lg",
				size === "md" && "size-11 rounded-xl",
				size === "lg" && "size-16 rounded-2xl",
				className,
			)}
		>
			<IntegrationMark
				mark={mark}
				className={size === "sm" ? "size-4" : size === "lg" ? "size-8" : "size-5"}
			/>
		</span>
	);
}
