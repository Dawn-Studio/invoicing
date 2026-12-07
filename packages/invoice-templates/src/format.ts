import type { Address } from "@dawnstudio/core";

/**
 * Formatting for printed invoices that doesn't depend on the invoice's language. Money,
 * dates and numbers do: templates get those from `useInvoiceLocale()`.
 */

/** Address as printed lines, skipping empty parts: "City Region Postcode" share a line. */
export function addressLines(address: Address): string[] {
	const cityLine = [address.postalCode, address.city, address.region].filter(Boolean).join(" ");
	return [address.line1, address.line2, cityLine, address.country].filter(
		(line) => line.trim() !== "",
	);
}
