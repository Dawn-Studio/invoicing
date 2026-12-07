import { cn } from "@dawnstudio/ui/lib/utils";
import { CreditCard, FileText, Hash, Link2, Paperclip, Send } from "lucide-react";
import type { Mark } from "../../integrations";
import { StatusBadge } from "../app/views";
import { IntegrationMark } from "../integration-mark";
import { Window } from "./shared";

/* Static pictures of an integration at work, for its page. Sample data only. */

function PdfChip({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-2.5 rounded-lg border bg-background py-1.5 pr-3.5 pl-1.5 text-xs",
				className,
			)}
		>
			<span className="flex size-7 items-center justify-center rounded-md bg-destructive/10 text-destructive">
				<FileText className="size-3.5" />
			</span>
			<span className="flex flex-col">
				<span className="font-medium">INV-2026-0058.pdf</span>
				<span className="text-[0.6875rem] text-muted-foreground">PDF · 84 KB</span>
			</span>
		</span>
	);
}

/** An email going out through the service, with the PDF attached. */
export function EmailDemo({ name, mark, from }: { name: string; mark: Mark; from: string }) {
	const rows: [string, string][] = [
		["From", `Dawn Studio <${from}>`],
		["To", "Ingrid Berg <accounts@nordlys.no>"],
		["Subject", "Invoice INV-2026-0058 from Dawn Studio"],
	];
	return (
		<Window
			title="Send INV-2026-0058"
			right={
				<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
					via <IntegrationMark mark={mark} className="size-3.5" /> {name}
				</span>
			}
			bodyClassName="text-sm"
		>
			<dl className="divide-y border-b">
				{rows.map(([label, value]) => (
					<div key={label} className="flex gap-3 px-4 py-2.5">
						<dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
						<dd className="min-w-0 truncate">{value}</dd>
					</div>
				))}
			</dl>
			<div className="flex flex-col gap-3 px-4 py-4 leading-relaxed text-muted-foreground">
				<p>Hi Ingrid,</p>
				<p>
					Here's invoice INV-2026-0058 for <span className="text-foreground">€12,140.00</span>, due
					on 21 December. You can pay by card here:{" "}
					<span className="text-foreground underline underline-offset-4">buy.stripe.com/…</span>
				</p>
				<p>Thanks, Dawn Studio</p>
			</div>
			<div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
				<span className="flex items-center gap-2 text-xs text-muted-foreground">
					<Paperclip className="size-3.5" />
					<PdfChip />
				</span>
				<span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">
					<Send className="size-3.5" /> Send
				</span>
			</div>
		</Window>
	);
}

/** The PDF and a message in a shared channel. */
export function ChatDemo() {
	return (
		<Window
			title={
				<span className="flex items-center gap-1 font-medium text-foreground">
					<Hash className="size-3.5 text-muted-foreground" /> nordlys-dawn
				</span>
			}
			bodyClassName="flex flex-col gap-5 px-4 py-5 text-sm"
		>
			<div className="flex gap-3">
				<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
					DS
				</span>
				<div className="flex min-w-0 flex-col gap-2">
					<p className="flex items-baseline gap-2">
						<span className="font-semibold">Maja at Dawn Studio</span>
						<span className="text-xs text-muted-foreground">10:42</span>
					</p>
					<p className="text-muted-foreground">
						Hi Ingrid, here's the invoice for November: €12,140.00, due on 21 December. Thanks for a
						great month!
					</p>
					<PdfChip className="self-start" />
				</div>
			</div>
			<div className="flex gap-3">
				<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold">
					IB
				</span>
				<div className="flex flex-col gap-1">
					<p className="flex items-baseline gap-2">
						<span className="font-semibold">Ingrid Berg</span>
						<span className="text-xs text-muted-foreground">10:51</span>
					</p>
					<p className="text-muted-foreground">Got it, paying it today.</p>
				</div>
			</div>
		</Window>
	);
}

/** The client's pay button, and the invoice marking itself paid. */
export function PaymentDemo() {
	const events = [
		{ icon: Link2, text: "Payment link created", when: "Dec 2" },
		{ icon: Send, text: "Sent to accounts@nordlys.no", when: "Dec 2" },
		{ icon: CreditCard, text: "€12,140.00 paid by card via Stripe", when: "Dec 4" },
	];
	return (
		<div className="flex flex-col gap-4">
			<div className="rounded-xl border bg-card p-5 shadow-window">
				<p className="text-xs text-muted-foreground">Dawn Studio · INV-2026-0058</p>
				<p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">€12,140.00</p>
				<div className="mt-5 flex flex-col gap-2">
					<span className="rounded-md border px-3 py-2 font-mono text-xs text-muted-foreground">
						4242 4242 4242 4242
					</span>
					<span className="inline-flex h-9 items-center justify-center rounded-md bg-[#635bff] text-sm font-medium text-white">
						Pay €12,140.00
					</span>
				</div>
			</div>
			<div className="rounded-xl border bg-card text-sm">
				<div className="flex items-center justify-between border-b px-4 py-2.5">
					<span className="font-medium">Timeline</span>
					<StatusBadge status="paid" />
				</div>
				<ol className="flex flex-col gap-3 px-4 py-3.5">
					{events.map(({ icon: Icon, text, when }, index) => (
						<li key={text} className="flex items-center gap-3">
							<span
								className={cn(
									"flex size-6 shrink-0 items-center justify-center rounded-full border",
									index === events.length - 1 && "border-success/40 text-success",
								)}
							>
								<Icon className="size-3" />
							</span>
							<span className="min-w-0 flex-1 truncate">{text}</span>
							<span className="text-xs text-muted-foreground">{when}</span>
						</li>
					))}
				</ol>
			</div>
		</div>
	);
}
