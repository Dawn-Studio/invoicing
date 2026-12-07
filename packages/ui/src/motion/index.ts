import type { Transition, Variants } from "motion/react";

/**
 * Shared motion tokens so the app and the landing page animate the same way. Quick, settled,
 * never bouncy: entrances ease out (`cubic-bezier(.22,1,.36,1)`), state changes use the
 * snappy curve the CSS uses (`ease-snappy`, `cubic-bezier(.2,0,0,1)`).
 */
export const easings = {
	snappy: [0.2, 0, 0, 1],
	out: [0.22, 1, 0.36, 1],
} as const;

export const transitions = {
	snappy: { type: "spring", stiffness: 500, damping: 40, mass: 1 },
	smooth: { type: "spring", stiffness: 260, damping: 32, mass: 1 },
	fade: { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] },
	enter: { duration: 0.35, ease: easings.out },
} satisfies Record<string, Transition>;

export const fadeIn: Variants = {
	hidden: { opacity: 0 },
	visible: { opacity: 1, transition: transitions.fade },
};

export const slideUp: Variants = {
	hidden: { opacity: 0, y: 8 },
	visible: { opacity: 1, y: 0, transition: transitions.smooth },
};

/** Rises a few pixels out of a soft blur, as Attio's sections do. */
export const rise: Variants = {
	hidden: { opacity: 0, y: 6, filter: "blur(2px)" },
	visible: { opacity: 1, y: 0, filter: "blur(0px)", transition: transitions.enter },
};

export const stagger = (staggerChildren = 0.04): Variants => ({
	hidden: {},
	visible: { transition: { staggerChildren } },
});
