import { emailValues, fillTemplate, type Invoice } from "@dawnstudio/core";
import { Button } from "@dawnstudio/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@dawnstudio/ui/components/dialog";
import { Field, FieldError, FieldLabel } from "@dawnstudio/ui/components/field";
import { Input } from "@dawnstudio/ui/components/input";
import { Label } from "@dawnstudio/ui/components/label";
import {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectTrigger,
	SelectValue,
} from "@dawnstudio/ui/components/select";
import { Spinner } from "@dawnstudio/ui/components/spinner";
import { Switch } from "@dawnstudio/ui/components/switch";
import { Textarea } from "@dawnstudio/ui/components/textarea";
import { useQueryClient } from "@tanstack/react-query";
import { AppWindow, MailCheck } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import type { IntegrationConnectionView } from "../../../../shared/contract";
import { IntegrationLogo } from "../../components/integration-logo";
import { showSaveError } from "../../lib/forms";
import {
	useCapable,
	useConnections,
	useCreatePaymentLink,
	usePaymentLink,
} from "../../lib/integrations";
import { useClient, useRpcQuery } from "../../lib/queries";
import { rpc } from "../../lib/rpc";

const isMac = window.api.platform === "darwin";

/** "app" = the user's own email app (Apple Mail draft or mailto); otherwise a connection id. */
type Method = "app" | (string & {});

/**
 * Send an issued invoice (or a reminder) with the PDF: through a connected email service or
 * Slack, or by opening the user's own email app and confirming afterwards.
 */
export function SendDialog({
	invoice,
	reminder,
	open,
	onOpenChange,
}: {
	invoice: Invoice;
	/** Start with the reminder template (overdue invoices). */
	reminder: boolean;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { data: defaults } = useRpcQuery("integrations.deliveryDefaults", undefined, {
		enabled: open,
	});
	// The form picks its starting method from these, so it waits for both.
	const { data: connections } = useConnections();
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-xl">
				{open && defaults && connections ? (
					<SendForm
						invoice={invoice}
						startAsReminder={reminder}
						defaults={defaults}
						onDone={() => onOpenChange(false)}
					/>
				) : null}
			</DialogContent>
		</Dialog>
	);
}

function SendForm({
	invoice,
	startAsReminder,
	defaults,
	onDone,
}: {
	invoice: Invoice;
	startAsReminder: boolean;
	defaults: { method: string | null; destinations: Record<string, { id: string; label: string }> };
	onDone: () => void;
}) {
	const queryClient = useQueryClient();
	const snapshot = invoice.snapshot;
	const senders = useCapable("deliver");
	const { data: emailTemplates } = useRpcQuery("emailTemplates.get");
	const { data: chatTemplates } = useRpcQuery("chatTemplates.get");
	const { data: client } = useClient(invoice.clientId ?? undefined);
	const { data: paymentLink } = usePaymentLink(invoice.id);
	const values = snapshot
		? emailValues(snapshot, invoice.amountPaid, { paymentLink: paymentLink?.url })
		: null;

	const [method, setMethod] = useState<Method>(() => {
		const saved = defaults.method;
		if (saved === "app") return "app";
		return senders.find((s) => s.id === saved)?.id ?? senders[0]?.id ?? "app";
	});
	const connection = senders.find((s) => s.id === method) ?? null;
	const chat = connection?.deliveryKind === "chat";

	const [reminder, setReminder] = useState(startAsReminder);
	const [to, setTo] = useState(snapshot?.client.email ?? "");
	const [destination, setDestination] = useState<{ id: string; label: string } | null>(
		connection ? (defaults.destinations[connection.id] ?? null) : null,
	);
	const [excluded, setExcluded] = useState<Set<string>>(new Set());
	const [edited, setEdited] = useState<{ subject: string; body: string } | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState<Method | null>(null);
	const [opened, setOpened] = useState<{ fileName: string; app: "mail" | "default" } | null>(null);

	// Until edited, the text follows the chosen template.
	const kind = reminder ? "reminder" : "invoice";
	const template = chat
		? chatTemplates && { subject: "", body: chatTemplates[kind].body }
		: emailTemplates?.[kind];
	const fill = (text: string) => (values ? fillTemplate(text, values) : "");
	const subject = chat
		? `${reminder ? "Reminder: invoice" : "Invoice"} ${invoice.number ?? ""}`.trim()
		: (edited?.subject ?? (template ? fill(template.subject) : ""));
	const body = edited?.body ?? (template ? fill(template.body) : "");
	const contacts = chat ? [] : (client?.contacts ?? []);
	const cc = contacts.map((c) => c.email).filter((email) => !excluded.has(email) && email !== to);

	const pickMethod = (next: Method) => {
		const nextConnection = senders.find((s) => s.id === next);
		// Email and chat text differ; switching between them starts from the template again.
		if ((nextConnection?.deliveryKind === "chat") !== chat) setEdited(null);
		setDestination(nextConnection ? (defaults.destinations[nextConnection.id] ?? null) : null);
		setError(null);
		setMethod(next);
	};

	const refreshActivity = () =>
		void queryClient.invalidateQueries({ queryKey: ["invoices", "events"] });

	const openApp = async (app: "mail" | "default") => {
		setError(null);
		setPending(isMac && app === "default" ? "default" : "app");
		try {
			const result = await rpc("invoices.email", { id: invoice.id, to, cc, subject, body, app });
			setOpened({ fileName: result.fileName, app });
		} catch (failure) {
			if (failure instanceof Error && /email/i.test(failure.message)) setError(failure.message);
			else showSaveError(failure);
		} finally {
			setPending(null);
		}
	};

	const deliver = async (through: IntegrationConnectionView) => {
		setError(null);
		setPending(through.id);
		try {
			const result = await rpc("integrations.deliver", {
				id: invoice.id,
				connectionId: through.id,
				to: chat ? (destination?.id ?? "") : to,
				toLabel: chat ? destination?.label : undefined,
				cc,
				subject,
				body,
				reminder,
			});
			refreshActivity();
			void queryClient.invalidateQueries({ queryKey: ["integrations"] });
			toast.success(
				`${reminder ? "Reminder" : invoice.number} sent to ${result.to} via ${through.providerName}`,
			);
			onDone();
		} catch (failure) {
			void queryClient.invalidateQueries({ queryKey: ["integrations"] });
			setError(failure instanceof Error ? failure.message : "Couldn't send it");
		} finally {
			setPending(null);
		}
	};

	const markSent = async () => {
		try {
			await rpc("invoices.markSent", { id: invoice.id, to, reminder });
			refreshActivity();
			toast.success(reminder ? "Reminder marked as sent" : `${invoice.number} marked as sent`);
			onDone();
		} catch (failure) {
			showSaveError(failure);
		}
	};

	if (opened) {
		return (
			<>
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<MailCheck className="size-5 text-brand-ink" />
						Did it go out?
					</DialogTitle>
					<DialogDescription>
						{opened.app === "mail"
							? `A draft to ${to} with ${opened.fileName} attached is open in Mail.`
							: `Your email app has the message to ${to}. Drag ${opened.fileName} from the folder that just opened into it.`}{" "}
						Mark it as sent once you've sent it, so it shows in the activity.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="ghost" onClick={onDone}>
						Not yet
					</Button>
					<Button onClick={markSent}>Mark as sent</Button>
				</DialogFooter>
			</>
		);
	}

	const ready = (chat ? Boolean(destination) : Boolean(to && subject.trim())) && pending === null;
	const primary = connection
		? chat
			? `Send to ${connection.providerName}`
			: "Send"
		: isMac
			? "Open in Mail"
			: "Open email app";

	return (
		<form
			className="flex flex-col gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (connection) void deliver(connection);
				else void openApp(isMac ? "mail" : "default");
			}}
		>
			<DialogHeader>
				<DialogTitle>{reminder ? "Send a reminder" : `Send ${invoice.number}`}</DialogTitle>
				<DialogDescription>
					{connection
						? `The PDF goes with the message${chat ? "" : " as an attachment"}. Edit the text below or change the templates in Settings.`
						: `The PDF is attached${isMac ? " in Apple Mail" : ""}. Edit the text below or change the templates in Settings.`}
				</DialogDescription>
			</DialogHeader>

			{senders.length > 0 ? (
				<MethodPicker senders={senders} value={method} onChange={pickMethod} />
			) : null}

			{chat && connection ? (
				<DestinationPicker
					connectionId={connection.id}
					value={destination}
					onChange={setDestination}
					error={error}
				/>
			) : (
				<Labeled label="To" error={error}>
					{(id) => (
						<Input
							id={id}
							type="email"
							value={to}
							onChange={(event) => setTo(event.target.value)}
							placeholder="billing@client.com"
							aria-invalid={Boolean(error)}
							autoFocus={!to}
						/>
					)}
				</Labeled>
			)}

			{contacts.length > 0 ? (
				<div className="flex flex-col gap-2">
					<span className="text-sm font-medium">Copy to</span>
					{contacts.map((contact) => (
						<div key={contact.email} className="flex items-center gap-2">
							<Switch
								id={`cc-${contact.email}`}
								size="sm"
								checked={!excluded.has(contact.email)}
								onCheckedChange={(checked) =>
									setExcluded((current) => {
										const next = new Set(current);
										if (checked) next.delete(contact.email);
										else next.add(contact.email);
										return next;
									})
								}
							/>
							<Label htmlFor={`cc-${contact.email}`} className="font-normal">
								{contact.name ? `${contact.name} · ` : ""}
								<span className="text-muted-foreground">{contact.email}</span>
							</Label>
						</div>
					))}
				</div>
			) : null}

			<div className="flex flex-col gap-2.5">
				{invoice.status === "issued" ? (
					<div className="flex items-center gap-2">
						<Switch
							id="as-reminder"
							size="sm"
							checked={reminder}
							onCheckedChange={(checked) => {
								setReminder(checked);
								setEdited(null);
							}}
						/>
						<Label htmlFor="as-reminder" className="font-normal">
							Payment reminder
						</Label>
					</div>
				) : null}
				<PaymentLinkSwitch
					invoice={invoice}
					hasLink={Boolean(paymentLink)}
					onAdded={() => setEdited(null)}
				/>
			</div>

			{chat ? null : (
				<Labeled label="Subject">
					{(id) => (
						<Input
							id={id}
							value={subject}
							onChange={(event) => setEdited({ subject: event.target.value, body })}
							maxLength={300}
						/>
					)}
				</Labeled>
			)}
			<Labeled label="Message">
				{(id) => (
					<Textarea
						id={id}
						value={body}
						onChange={(event) => setEdited({ subject, body: event.target.value })}
						rows={chat ? 5 : 8}
						className="max-h-72"
					/>
				)}
			</Labeled>

			<DialogFooter className="sm:justify-between">
				{!connection && isMac ? (
					<Button
						type="button"
						variant="ghost"
						onClick={() => openApp("default")}
						disabled={!ready}
					>
						{pending === "default" ? <Spinner /> : null}
						Other email app
					</Button>
				) : (
					<span />
				)}
				<Button type="submit" disabled={!ready}>
					{pending === method ? <Spinner /> : null}
					{primary}
				</Button>
			</DialogFooter>
		</form>
	);
}

function MethodPicker({
	senders,
	value,
	onChange,
}: {
	senders: IntegrationConnectionView[];
	value: Method;
	onChange: (value: Method) => void;
}) {
	const id = useId();
	return (
		<Field>
			<FieldLabel htmlFor={id}>Send with</FieldLabel>
			<Select value={value} onValueChange={onChange}>
				<SelectTrigger id={id}>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{senders.map((sender) => (
						<SelectItem key={sender.id} value={sender.id}>
							<IntegrationLogo provider={sender.provider} />
							{sender.providerName}
							<span className="text-muted-foreground">{sender.label}</span>
						</SelectItem>
					))}
					<SelectItem value="app">
						<AppWindow />
						{isMac ? "Apple Mail or another email app" : "Your email app"}
					</SelectItem>
				</SelectContent>
			</Select>
		</Field>
	);
}

function DestinationPicker({
	connectionId,
	value,
	onChange,
	error,
}: {
	connectionId: string;
	value: { id: string; label: string } | null;
	onChange: (value: { id: string; label: string }) => void;
	error: string | null;
}) {
	const id = useId();
	const {
		data,
		isPending,
		error: loadError,
	} = useRpcQuery("integrations.destinations", { id: connectionId }, { staleTime: 5 * 60_000 });
	const destinations = data ?? [];
	// The remembered one stays pickable even if the list doesn't have it (left the channel).
	const options =
		value && !destinations.some((d) => d.id === value.id)
			? [{ id: value.id, name: value.label, kind: "channel" as const }, ...destinations]
			: destinations;
	const channels = options.filter((d) => d.kind === "channel");
	const people = options.filter((d) => d.kind === "person");
	const message = error ?? (loadError instanceof Error ? loadError.message : null);
	return (
		<Field data-invalid={Boolean(message)}>
			<FieldLabel htmlFor={id}>To</FieldLabel>
			<Select
				value={value?.id ?? ""}
				onValueChange={(next) => {
					const picked = options.find((d) => d.id === next);
					if (picked) onChange({ id: picked.id, label: picked.name });
				}}
				disabled={isPending && !value}
			>
				<SelectTrigger id={id} aria-invalid={Boolean(message)}>
					<SelectValue
						placeholder={isPending ? "Loading channels…" : "Choose a channel or person"}
					/>
				</SelectTrigger>
				<SelectContent>
					{channels.length > 0 ? (
						<SelectGroup>
							<SelectLabel>Channels</SelectLabel>
							{channels.map((d) => (
								<SelectItem key={d.id} value={d.id}>
									{d.name}
								</SelectItem>
							))}
						</SelectGroup>
					) : null}
					{people.length > 0 ? (
						<SelectGroup>
							<SelectLabel>People</SelectLabel>
							{people.map((d) => (
								<SelectItem key={d.id} value={d.id}>
									{d.name}
								</SelectItem>
							))}
						</SelectGroup>
					) : null}
				</SelectContent>
			</Select>
			{message ? (
				<FieldError>{message}</FieldError>
			) : !isPending && channels.length === 0 ? (
				<span className="text-sm text-muted-foreground">
					No channels yet: invite the app to one in Slack (/invite in the channel).
				</span>
			) : null}
		</Field>
	);
}

/** Adds a Stripe link before sending, when Stripe is connected and the invoice has none. */
function PaymentLinkSwitch({
	invoice,
	hasLink,
	onAdded,
}: {
	invoice: Invoice;
	hasLink: boolean;
	onAdded: () => void;
}) {
	const payments = useCapable("payment-link");
	const create = useCreatePaymentLink();
	const open = invoice.status === "issued" && invoice.total > invoice.amountPaid;
	if (!open || payments.length === 0) return null;

	const add = async () => {
		try {
			await create.mutateAsync({ invoiceId: invoice.id });
			onAdded();
		} catch (error) {
			showSaveError(error);
		}
	};

	return (
		<div className="flex items-center gap-2">
			<Switch
				id="payment-link"
				size="sm"
				checked={hasLink}
				disabled={hasLink || create.isPending}
				onCheckedChange={(checked) => checked && void add()}
			/>
			<Label htmlFor="payment-link" className="font-normal">
				{hasLink ? "Payment link included" : "Add a payment link"}
				{create.isPending ? <Spinner className="ml-1" /> : null}
			</Label>
		</div>
	);
}

function Labeled({
	label,
	error,
	children,
}: {
	label: string;
	error?: string | null;
	children: (id: string) => ReactNode;
}) {
	const id = useId();
	return (
		<Field data-invalid={Boolean(error)}>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			{children(id)}
			{error ? <FieldError>{error}</FieldError> : null}
		</Field>
	);
}
