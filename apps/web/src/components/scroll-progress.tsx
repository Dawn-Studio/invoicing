import { motion, useScroll, useSpring } from "motion/react";

/** A hairline in the accent colour across the top of the window, as long as you've read. */
export function ScrollProgress() {
	const { scrollYProgress } = useScroll();
	const scaleX = useSpring(scrollYProgress, { stiffness: 300, damping: 40, restDelta: 0.001 });
	return (
		<motion.div
			aria-hidden="true"
			className="fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-primary"
			style={{ scaleX }}
		/>
	);
}
