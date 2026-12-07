import { cn } from "@dawnstudio/ui/lib/utils";
import { Inbox, type LucideIcon, Mail, Plug } from "lucide-react";
import type { CSSProperties } from "react";
import gmail from "../assets/integrations/gmail.svg";
import gmailColor from "../assets/integrations/gmail-color.svg";
import resend from "../assets/integrations/resend.svg";
import slack from "../assets/integrations/slack.svg";
import slackColor from "../assets/integrations/slack-color.svg";
import stripe from "../assets/integrations/stripe.svg";
import { ProviderLogo } from "./provider-logo";

const LOGOS: Record<string, string> = { gmail, resend, slack, stripe };
/** Services without a usable mark (Microsoft asks icon sets not to carry its logos). */
const ICONS: Record<string, LucideIcon> = { smtp: Mail, outlook: Inbox };

/** A provider's mark in the current text colour; SMTP and Outlook get a generic icon. */
export function IntegrationLogo({ provider, className }: { provider: string; className?: string }) {
	const logo = LOGOS[provider];
	if (logo) return <ProviderLogo logo={logo} className={className} />;
	const Icon = ICONS[provider] ?? Plug;
	return <Icon aria-hidden="true" className={cn("size-4 shrink-0", className)} />;
}

/**
 * How each service looks on its tile: a full-colour mark on white, or a white mark on the
 * brand colour. Brand colours are the services' own.
 */
type Brand =
	| { kind: "image"; src: string; background: string }
	| { kind: "mark"; background: string; color: string };

const BRANDS: Record<string, Brand> = {
	gmail: { kind: "image", src: gmailColor, background: "#ffffff" },
	slack: { kind: "image", src: slackColor, background: "#ffffff" },
	stripe: { kind: "mark", background: "#635bff", color: "#ffffff" },
	resend: { kind: "mark", background: "#000000", color: "#ffffff" },
	outlook: { kind: "mark", background: "linear-gradient(135deg, #28a8ea, #0a64c8)", color: "#fff" },
	smtp: { kind: "mark", background: "linear-gradient(135deg, #64748b, #334155)", color: "#fff" },
};

/** The service's logo in colour on a rounded tile, for integration cards and dialogs. */
export function IntegrationTile({ provider, className }: { provider: string; className?: string }) {
	const brand = BRANDS[provider];
	const style: CSSProperties | undefined = brand
		? { background: brand.background, color: brand.kind === "mark" ? brand.color : undefined }
		: undefined;
	return (
		<span
			className={cn(
				"grid size-11 shrink-0 place-items-center rounded-xl shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]",
				!brand && "bg-muted text-foreground",
				className,
			)}
			style={style}
		>
			{brand?.kind === "image" ? (
				<img src={brand.src} alt="" aria-hidden="true" className="size-[55%] object-contain" />
			) : (
				<IntegrationLogo provider={provider} className="size-1/2" />
			)}
		</span>
	);
}
