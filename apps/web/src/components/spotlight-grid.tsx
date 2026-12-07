import { cn } from "@dawnstudio/ui/lib/utils";
import { useEffect, useRef } from "react";

/**
 * A hairline grid behind a section, faint everywhere and lit in the accent colour around the
 * pointer. Fills its positioned parent and follows the pointer over that parent; the position
 * goes straight into CSS variables, so moving the mouse never re-renders.
 */
export function SpotlightGrid({
	className,
	size = 40,
	fade = "radial-gradient(ellipse at 50% 40%, black, transparent 75%)",
}: {
	className?: string;
	/** Cell size in px. */
	size?: number;
	/** Mask for the faint base grid. */
	fade?: string;
}) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const element = ref.current;
		const host = element?.parentElement;
		if (!element || !host) return;
		if (!window.matchMedia("(hover: hover)").matches) return;
		let frame = 0;
		const move = (event: PointerEvent) => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const rect = host.getBoundingClientRect();
				element.style.setProperty("--x", `${event.clientX - rect.left}px`);
				element.style.setProperty("--y", `${event.clientY - rect.top}px`);
				element.style.setProperty("--lit", "1");
			});
		};
		const leave = () => element.style.setProperty("--lit", "0");
		host.addEventListener("pointermove", move);
		host.addEventListener("pointerleave", leave);
		return () => {
			cancelAnimationFrame(frame);
			host.removeEventListener("pointermove", move);
			host.removeEventListener("pointerleave", leave);
		};
	}, []);

	const lines = (color: string) =>
		`linear-gradient(to right, ${color} 1px, transparent 1px), linear-gradient(to bottom, ${color} 1px, transparent 1px)`;

	return (
		<div
			ref={ref}
			aria-hidden="true"
			className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
			style={{ "--x": "50%", "--y": "30%", "--lit": "0" } as React.CSSProperties}
		>
			<div
				className="absolute inset-0"
				style={{
					backgroundImage: lines("var(--border)"),
					backgroundSize: `${size}px ${size}px`,
					maskImage: fade,
					WebkitMaskImage: fade,
				}}
			/>
			<div
				className="absolute inset-0 transition-opacity duration-500"
				style={{
					opacity: "var(--lit)",
					backgroundImage: lines("color-mix(in oklab, var(--primary) 70%, transparent)"),
					backgroundSize: `${size}px ${size}px`,
					maskImage: "radial-gradient(220px circle at var(--x) var(--y), black, transparent)",
					WebkitMaskImage: "radial-gradient(220px circle at var(--x) var(--y), black, transparent)",
				}}
			/>
		</div>
	);
}
