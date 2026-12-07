import type { Invoice } from "@dawnstudio/core";
import { Button } from "@dawnstudio/ui/components/button";
import {
	Panel,
	PanelBody,
	PanelHeader,
	PanelLabel,
	PanelTitle,
} from "@dawnstudio/ui/components/panel";
import { Spinner } from "@dawnstudio/ui/components/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardCopy, CreditCard, ExternalLink, RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { formatAmount, formatTimestamp } from "../../lib/format";
import { showSaveError } from "../../lib/forms";
import {
	useCapable,
	useCreatePaymentLink,
	useDeactivatePaymentLink,
	usePaymentLink,
} from "../../lib/integrations";
import { rpc } from "../../lib/rpc";

/**
 * The invoice's online payment link (Stripe): make one, copy it, or switch it off. Opening
 * the invoice asks the provider whether it was paid; payments are recorded automatically.
 */
export function PaymentLinkPanel({ invoice }: { invoice: Invoice }) {
	const queryClient = useQueryClient();
	const providers = useCapable("payment-link");
	const { data: link } = usePaymentLink(invoice.id);
	const create = useCreatePaymentLink();
	const deactivate = useDeactivatePaymentLink();
	const open = invoice.status === "issued" && invoice.total > invoice.amountPaid;

	const sync = useMutation({
		mutationFn: () => rpc("paymentLinks.sync", { invoiceId: invoice.id }),
		onSuccess: ({ recorded }) => {
			for (const key of ["invoices", "clients", "reports", "paymentLinks"]) {
				void queryClient.invalidateQueries({ queryKey: [key] });
			}
			if (recorded) toast.success(`Payment received for ${invoice.number} via the payment link`);
		},
	});

	// Check once per visit; main skips links it checked moments ago.
	const linkId = link?.id;
	const { mutate: check } = sync;
	useEffect(() => {
		if (linkId) check(undefined, { onError: () => {} });
	}, [linkId, check]);

	if (!open || (!link && providers.length === 0)) return null;

	const onCreate = async () => {
		try {
			const created = await create.mutateAsync({ invoiceId: invoice.id });
			await navigator.clipboard.writeText(created.url).catch(() => {});
			toast.success("Payment link created and copied");
		} catch (error) {
			showSaveError(error);
		}
	};

	const onCopy = async () => {
		if (!link) return;
		try {
			await navigator.clipboard.writeText(link.url);
			toast.success("Payment link copied");
		} catch (error) {
			showSaveError(error);
		}
	};

	const onDeactivate = async () => {
		if (!link) return;
		try {
			await deactivate.mutateAsync({ id: link.id });
			toast.success("Payment link switched off");
		} catch (error) {
			showSaveError(error);
		}
	};

	const onCheck = () =>
		sync.mutate(undefined, {
			onSuccess: ({ recorded }) => {
				if (!recorded) toast.success("No new payments yet");
			},
			onError: (error) => showSaveError(error),
		});

	return (
		<Panel>
			<PanelHeader>
				<PanelTitle>Payment link</PanelTitle>
				<PanelLabel>{link ? "Active" : (providers[0]?.providerName ?? "")}</PanelLabel>
			</PanelHeader>
			<PanelBody className="flex flex-col gap-3">
				{link ? (
					<>
						<a
							href={link.url}
							target="_blank"
							rel="noreferrer"
							className="flex min-w-0 items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm hover:bg-muted/60"
						>
							<span className="min-w-0 flex-1 truncate font-mono">{link.url}</span>
							<ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
						</a>
						<p className="text-sm text-muted-foreground">
							Pays {formatAmount(link.amount, link.currency)} {link.currency} by card. Payments are
							recorded here automatically
							{link.lastCheckedAt ? ` (checked ${formatTimestamp(link.lastCheckedAt)})` : ""}.
							Sending the invoice includes the link.
						</p>
						<div className="flex flex-wrap gap-2">
							<Button size="sm" variant="outline" onClick={onCopy}>
								<ClipboardCopy />
								Copy link
							</Button>
							<Button size="sm" variant="ghost" onClick={onCheck} disabled={sync.isPending}>
								{sync.isPending ? <Spinner /> : <RefreshCw />}
								Check for payment
							</Button>
							<Button
								size="sm"
								variant="ghost"
								className="ml-auto text-muted-foreground"
								onClick={onDeactivate}
								disabled={deactivate.isPending}
							>
								Switch off
							</Button>
						</div>
					</>
				) : (
					<div className="flex items-center gap-4">
						<p className="flex-1 text-[0.9375rem] text-muted-foreground">
							Let {invoice.snapshot?.client.name ?? "the client"} pay the balance by card. The
							invoice is marked paid when the payment comes in.
						</p>
						<Button size="sm" variant="outline" onClick={onCreate} disabled={create.isPending}>
							{create.isPending ? <Spinner /> : <CreditCard />}
							Create link
						</Button>
					</div>
				)}
			</PanelBody>
		</Panel>
	);
}
