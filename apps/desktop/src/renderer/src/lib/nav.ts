import {
	ChartColumn,
	FileText,
	LayoutDashboard,
	type LucideIcon,
	Package,
	Settings,
	Users,
} from "lucide-react";

export interface NavEntry {
	to: string;
	label: string;
	icon: LucideIcon;
}

/** The sidebar's sections; page headers show the same icon for the section they're in. */
export const OVERVIEW_NAV: NavEntry[] = [
	{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
	{ to: "/reports", label: "Reports", icon: ChartColumn },
];
export const BILLING_NAV: NavEntry[] = [
	{ to: "/invoices", label: "Invoices", icon: FileText },
	{ to: "/clients", label: "Clients", icon: Users },
	{ to: "/items", label: "Items", icon: Package },
];
export const SETTINGS_NAV: NavEntry = { to: "/settings", label: "Settings", icon: Settings };

/** The icon of the section a path belongs to, e.g. FileText for /invoices/42. */
export function sectionIcon(pathname: string): LucideIcon | undefined {
	return [...OVERVIEW_NAV, ...BILLING_NAV, SETTINGS_NAV].find(
		(entry) => pathname === entry.to || pathname.startsWith(`${entry.to}/`),
	)?.icon;
}
