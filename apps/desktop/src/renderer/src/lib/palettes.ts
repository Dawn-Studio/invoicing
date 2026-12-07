import type { Palette } from "../../../shared/contract";

/** The palettes in Settings → Appearance, in order. Colours live in packages/ui palettes.css. */
export const PALETTE_OPTIONS: { value: Palette; label: string }[] = [
	{ value: "violet", label: "Violet" },
	{ value: "mono", label: "Mono" },
	{ value: "lime", label: "Lime" },
	{ value: "mint", label: "Mint" },
	{ value: "teal", label: "Teal" },
	{ value: "sky", label: "Sky" },
	{ value: "indigo", label: "Indigo" },
	{ value: "rose", label: "Rose" },
	{ value: "coral", label: "Coral" },
	{ value: "amber", label: "Amber" },
];

/** Themes the whole window with a palette. */
export function applyPalette(palette: string) {
	document.documentElement.dataset.palette = palette;
}
