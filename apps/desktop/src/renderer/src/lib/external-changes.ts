import { useSyncExternalStore } from "react";

/**
 * Counts changes the assistant or Claude made to each invoice while it may be open. The draft
 * editor keeps its own copy of the form, so it remounts (from the refetched invoice) when its
 * count moves; its own autosaves don't count.
 */

const revisions = new Map<string, number>();
const listeners = new Set<() => void>();

export function bumpInvoiceRevision(invoiceId: string) {
	revisions.set(invoiceId, (revisions.get(invoiceId) ?? 0) + 1);
	for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

export function useInvoiceRevision(invoiceId: string): number {
	return useSyncExternalStore(subscribe, () => revisions.get(invoiceId) ?? 0);
}
