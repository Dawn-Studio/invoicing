import type { Capability, FieldSpec } from "@dawnstudio/integrations/types";
import { Alert, AlertDescription } from "@dawnstudio/ui/components/alert";
import { Badge } from "@dawnstudio/ui/components/badge";
import { Button } from "@dawnstudio/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@dawnstudio/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@dawnstudio/ui/components/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@dawnstudio/ui/components/field";
import { Input } from "@dawnstudio/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@dawnstudio/ui/components/select";
import { Spinner } from "@dawnstudio/ui/components/spinner";
import { cn } from "@dawnstudio/ui/lib/utils";
import {
	CircleAlert,
	Ellipsis,
	ExternalLink,
	LockKeyhole,
	Pencil,
	Plus,
	RefreshCw,
	Unplug,
} from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import type { IntegrationConnectionView, ProviderInfo } from "../../../../shared/contract";
import { IntegrationLogo, IntegrationTile } from "../../components/integration-logo";
import { showSaveError } from "../../lib/forms";
import {
	useCheckConnection,
	useConnect,
	useConnections,
	useDisconnect,
	useProviders,
	useSignIn,
	useUpdateConnection,
} from "../../lib/integrations";
import { RpcError, rpc } from "../../lib/rpc";

const GROUPS: { title: string; description: string; capability: Capability }[] = [
	{
		title: "Send invoices",
		description: "Email the PDF from your own address, or post it in Slack.",
		capability: "deliver",
	},
	{
		title: "Get paid online",
		description: "Add a card payment link to invoices and mark them paid automatically.",
		capability: "payment-link",
	},
];

/** Settings → Integrations: a marketplace of services to connect to this workspace. */
export function IntegrationsPanel() {
	const { data: providers = [] } = useProviders();
	const { data: connections = [] } = useConnections();
	const [editing, setEditing] = useState<{
		provider: ProviderInfo;
		connection: IntegrationConnectionView | null;
	} | null>(null);

	return (
		<>
			{GROUPS.map((group) => {
				const members = providers.filter((p) => p.capabilities.includes(group.capability));
				const connected = connections.filter((c) => c.capabilities.includes(group.capability));
				return (
					<section key={group.title} className="flex flex-col gap-3">
						<div className="flex items-end justify-between gap-3 px-1">
							<div className="flex flex-col gap-0.5">
								<h2 className="text-[0.9375rem] font-medium">{group.title}</h2>
								<p className="text-sm text-muted-foreground">{group.description}</p>
							</div>
							{connected.length > 0 ? (
								<span className="shrink-0 text-xs text-muted-foreground tabular-nums">
									{connected.length} connected
								</span>
							) : null}
						</div>
						<ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							{members.map((provider) => (
								<ProviderCard
									key={provider.id}
									provider={provider}
									connections={connections.filter((c) => c.provider === provider.id)}
									onEdit={(connection) => setEditing({ provider, connection })}
								/>
							))}
						</ul>
					</section>
				);
			})}
			<p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
				<LockKeyhole className="size-3.5 shrink-0" />
				Keys and sign-ins stay in this computer's keychain, never in workspace files or backups.
			</p>
			<ConnectDialog editing={editing} onClose={() => setEditing(null)} />
		</>
	);
}

const category = (provider: ProviderInfo) =>
	provider.capabilities.includes("payment-link")
		? "Payments"
		: provider.deliveryKind === "chat"
			? "Chat"
			: "Email";

function ProviderCard({
	provider,
	connections,
	onEdit,
}: {
	provider: ProviderInfo;
	connections: IntegrationConnectionView[];
	onEdit: (connection: IntegrationConnectionView | null) => void;
}) {
	// One payment account per workspace; senders can have several (two mailboxes, say).
	const single = provider.capabilities.includes("payment-link");
	const canAdd = !(single && connections.length > 0);
	const reachable = provider.signIn?.available || provider.fields.some((field) => field.secret);
	const broken = connections.some((c) => c.needsSecrets || c.status === "error");
	const connected = connections.length > 0;

	return (
		<li
			className={cn(
				"flex flex-col gap-4 rounded-xl border bg-panel p-5 shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition-colors dark:shadow-none",
				!connected && reachable && "hover:border-foreground/15",
			)}
		>
			<div className="flex items-start justify-between gap-3">
				<IntegrationTile provider={provider.id} className="size-12" />
				{connected ? (
					<span
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
							broken ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success",
						)}
					>
						<span
							aria-hidden="true"
							className={cn("size-1.5 rounded-full", broken ? "bg-destructive" : "bg-success")}
						/>
						{broken ? "Needs attention" : "Connected"}
					</span>
				) : null}
			</div>

			<div className="flex flex-col gap-1">
				<h3 className="text-base font-medium">{provider.name}</h3>
				<p className="text-sm text-muted-foreground">{provider.description}</p>
			</div>

			{connected ? (
				<ul className="-mx-1 flex flex-col border-t pt-2">
					{connections.map((connection) => (
						<ConnectionRow
							key={connection.id}
							connection={connection}
							onEdit={() => onEdit(connection)}
						/>
					))}
				</ul>
			) : null}

			<div className="mt-auto flex items-center justify-between gap-2">
				<div className="flex flex-wrap gap-1.5">
					<Badge variant="outline">{category(provider)}</Badge>
					{provider.signIn?.available ? <Badge variant="outline">Sign in</Badge> : null}
				</div>
				{!canAdd ? null : !reachable ? (
					<span className="text-xs text-muted-foreground">Coming soon</span>
				) : connected ? (
					<Button size="sm" variant="ghost" onClick={() => onEdit(null)}>
						<Plus />
						Add another
					</Button>
				) : (
					<Button size="sm" variant="secondary" onClick={() => onEdit(null)}>
						Connect
					</Button>
				)}
			</div>
		</li>
	);
}

function ConnectionRow({
	connection,
	onEdit,
}: {
	connection: IntegrationConnectionView;
	onEdit: () => void;
}) {
	const check = useCheckConnection();
	const disconnect = useDisconnect();
	const broken = connection.needsSecrets || connection.status === "error";

	const onCheck = async () => {
		try {
			const result = await check.mutateAsync({ id: connection.id });
			if (result.status === "connected") toast.success(`${connection.label} works`);
			else toast.error(result.statusMessage);
		} catch (error) {
			showSaveError(error);
		}
	};

	const onDisconnect = async () => {
		try {
			await disconnect.mutateAsync({ id: connection.id });
			toast.success(`${connection.providerName} disconnected`);
		} catch (error) {
			showSaveError(error);
		}
	};

	const detail = connection.needsSecrets
		? "Not signed in on this computer"
		: connection.statusMessage;

	return (
		<li className="flex min-h-8 items-center gap-2 text-sm">
			<span
				aria-hidden="true"
				className={cn("size-1.5 shrink-0 rounded-full", broken ? "bg-destructive" : "bg-success")}
			/>
			<span className="min-w-0 truncate">
				{connection.label}
				{detail ? (
					<span className={broken ? "text-destructive" : "text-muted-foreground"}>
						{" · "}
						{detail}
					</span>
				) : null}
			</span>
			<div className="ml-auto flex shrink-0 items-center gap-1">
				{broken ? (
					<Button size="xs" variant="outline" onClick={onEdit}>
						{connection.via === "signIn" || connection.needsSecrets ? "Reconnect" : "Fix"}
					</Button>
				) : null}
				{check.isPending ? <Spinner className="size-3.5 text-muted-foreground" /> : null}
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon-sm"
							className="size-7 text-muted-foreground"
							aria-label={`${connection.label} actions`}
						>
							<Ellipsis />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						{!connection.needsSecrets ? (
							<DropdownMenuItem onSelect={() => void onCheck()} disabled={check.isPending}>
								<RefreshCw />
								Check connection
							</DropdownMenuItem>
						) : null}
						<DropdownMenuItem onSelect={onEdit}>
							<Pencil />
							Edit
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							variant="destructive"
							onSelect={() => void onDisconnect()}
							disabled={disconnect.isPending}
						>
							<Unplug />
							Disconnect
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</li>
	);
}

type Values = Record<string, string>;

const initialValues = (provider: ProviderInfo, connection: IntegrationConnectionView | null) =>
	Object.fromEntries(
		provider.fields.map((field) => {
			const saved = field.secret ? undefined : connection?.config[field.name];
			const value = saved ?? (connection ? "" : field.default) ?? "";
			return [field.name, String(value)];
		}),
	) as Values;

function ConnectDialog({
	editing,
	onClose,
}: {
	editing: { provider: ProviderInfo; connection: IntegrationConnectionView | null } | null;
	onClose: () => void;
}) {
	return (
		<Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="sm:max-w-lg">
				{editing ? (
					<ConnectForm
						key={`${editing.provider.id}-${editing.connection?.id ?? "new"}`}
						provider={editing.provider}
						connection={editing.connection}
						onDone={onClose}
					/>
				) : null}
			</DialogContent>
		</Dialog>
	);
}

type Mode = "signIn" | "key";

function ConnectForm({
	provider,
	connection,
	onDone,
}: {
	provider: ProviderInfo;
	connection: IntegrationConnectionView | null;
	onDone: () => void;
}) {
	const connect = useConnect();
	const update = useUpdateConnection();
	const signIn = useSignIn();
	const signInReady = provider.signIn?.available === true;
	const takesKey = provider.fields.some((field) => field.secret);
	const broken = Boolean(connection && (connection.needsSecrets || connection.status === "error"));
	// Sign-in is the way in when it's set up, unless this connection was made with a key.
	const [mode, setMode] = useState<Mode>(() =>
		signInReady && (!connection || connection.via === "signIn" || !takesKey) ? "signIn" : "key",
	);
	const [values, setValues] = useState(() => initialValues(provider, connection));
	const [label, setLabel] = useState(connection?.label ?? "");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [failure, setFailure] = useState<string | null>(null);
	const saving = connect.isPending || update.isPending;
	const labelId = useId();
	// Gmail and Outlook only sign in; without the app's registration there's no way in.
	const unavailable = !signInReady && !takesKey;
	/** A connection that has to sign in before anything else works. */
	const brokenSignIn = mode === "signIn" && broken;
	const fields = provider.fields.filter((field) => mode === "key" || !field.secret);

	const run = async (action: () => Promise<{ label: string }>, done: string) => {
		setErrors({});
		setFailure(null);
		try {
			const result = await action();
			toast.success(done.replace("{label}", result.label));
			onDone();
		} catch (error) {
			if (error instanceof RpcError && error.code === "VALIDATION" && error.issues.length > 0) {
				setErrors(
					Object.fromEntries(
						error.issues.map((issue) => [issue.path.split(".").pop() ?? "", issue.message]),
					),
				);
				return;
			}
			setFailure(error instanceof Error ? error.message : "Couldn't connect");
		}
	};

	const onSignIn = () =>
		run(
			() =>
				signIn.mutateAsync({
					provider: provider.id,
					connectionId: connection?.id,
					label,
					values,
				}),
			connection ? "Signed in again" : `${provider.name} connected as {label}`,
		);

	const onSave = () =>
		run(
			() =>
				connection
					? update.mutateAsync({ id: connection.id, label, values })
					: connect.mutateAsync({ provider: provider.id, label, values }),
			connection ? "Connection updated" : `${provider.name} connected as {label}`,
		);

	return (
		<form
			className="flex flex-col gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (mode === "signIn" && (!connection || brokenSignIn)) void onSignIn();
				else void onSave();
			}}
		>
			<DialogHeader className="flex-row items-center gap-3 text-left">
				<IntegrationTile provider={provider.id} className="size-10" />
				<div className="flex flex-col gap-1">
					<DialogTitle>
						{connection ? `Edit ${provider.name}` : `Connect ${provider.name}`}
					</DialogTitle>
					<DialogDescription>{provider.description}</DialogDescription>
				</div>
			</DialogHeader>

			{unavailable ? (
				<Alert>
					<CircleAlert />
					<AlertDescription>
						Signing in with {provider.name} isn't set up in this build of the app yet.
					</AlertDescription>
				</Alert>
			) : null}

			{mode === "key" && !connection && provider.setup.length > 0 ? (
				<div className="flex flex-col gap-2 rounded-md bg-muted/50 px-3.5 py-3 text-sm">
					<ol className="flex list-decimal flex-col gap-1 pl-4 text-muted-foreground">
						{provider.setup.map((step) => (
							<li key={step}>{step}</li>
						))}
					</ol>
					<a
						href={provider.docsUrl}
						target="_blank"
						rel="noreferrer"
						className="inline-flex w-fit items-center gap-1 text-foreground underline-offset-2 hover:underline"
					>
						{provider.name} help
						<ExternalLink className="size-3.5" />
					</a>
				</div>
			) : null}

			{unavailable ? null : (
				<div className="flex flex-col gap-4">
					{fields.map((field) => (
						<SpecField
							key={field.name}
							field={field}
							value={values[field.name] ?? ""}
							error={errors[field.name]}
							editing={connection !== null}
							onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
						/>
					))}
					<Field>
						<FieldLabel htmlFor={labelId}>Name</FieldLabel>
						<Input
							id={labelId}
							value={label}
							onChange={(event) => setLabel(event.target.value)}
							placeholder="Optional; the account name is used otherwise"
							maxLength={120}
						/>
					</Field>
				</div>
			)}

			{mode === "signIn" && signIn.isPending ? (
				<div className="flex items-center gap-2 rounded-md bg-muted/50 px-3.5 py-3 text-sm">
					<Spinner />
					<span className="flex-1">Finish signing in in your browser…</span>
					<Button
						type="button"
						size="xs"
						variant="ghost"
						onClick={() => void rpc("integrations.cancelSignIn")}
					>
						Cancel
					</Button>
				</div>
			) : mode === "signIn" && provider.signIn?.note && !connection ? (
				<p className="text-sm text-muted-foreground">{provider.signIn.note}</p>
			) : null}

			{failure ? (
				<Alert variant="destructive">
					<CircleAlert />
					<AlertDescription>{failure}</AlertDescription>
				</Alert>
			) : null}

			<DialogFooter className="items-center sm:justify-between">
				{signInReady && takesKey && (!connection || broken) ? (
					<Button
						type="button"
						variant="link"
						className="px-0 text-muted-foreground"
						onClick={() => {
							setMode(mode === "signIn" ? "key" : "signIn");
							setFailure(null);
							setErrors({});
						}}
					>
						{mode === "signIn" ? "Use a key instead" : `${provider.signIn?.label} instead`}
					</Button>
				) : (
					<span />
				)}
				<div className="flex gap-2">
					<Button type="button" variant="ghost" onClick={onDone}>
						Cancel
					</Button>
					{unavailable ? null : mode === "signIn" && connection && !brokenSignIn ? (
						<>
							<Button
								type="button"
								variant="outline"
								onClick={() => void onSignIn()}
								disabled={signIn.isPending || saving}
							>
								Sign in again
							</Button>
							<Button type="submit" disabled={signIn.isPending || saving}>
								{saving ? <Spinner /> : null}
								Save
							</Button>
						</>
					) : mode === "signIn" ? (
						<Button type="submit" disabled={signIn.isPending}>
							{signIn.isPending ? (
								<Spinner />
							) : (
								<IntegrationLogo provider={provider.id} className="size-3.5" />
							)}
							{connection ? "Sign in again" : provider.signIn?.label}
						</Button>
					) : (
						<Button type="submit" disabled={saving}>
							{saving ? <Spinner /> : null}
							{saving ? "Checking…" : connection ? "Save" : "Connect"}
						</Button>
					)}
				</div>
			</DialogFooter>
		</form>
	);
}

function SpecField({
	field,
	value,
	error,
	editing,
	onChange,
}: {
	field: FieldSpec;
	value: string;
	error?: string;
	/** Secret fields of a saved connection may stay empty to keep what's stored. */
	editing: boolean;
	onChange: (value: string) => void;
}) {
	const id = useId();
	const placeholder =
		field.secret && editing ? "Saved · leave empty to keep it" : field.placeholder;
	return (
		<Field data-invalid={Boolean(error)}>
			<FieldLabel htmlFor={id}>
				{field.label}
				{field.optional ? (
					<span className="font-normal text-muted-foreground"> (optional)</span>
				) : null}
			</FieldLabel>
			{field.kind === "select" ? (
				<Select value={value} onValueChange={onChange}>
					<SelectTrigger id={id}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{field.options?.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			) : (
				<Input
					id={id}
					type={
						field.kind === "password"
							? "password"
							: field.kind === "number"
								? "number"
								: field.kind === "email"
									? "email"
									: "text"
					}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					placeholder={placeholder}
					autoComplete="off"
					spellCheck={false}
					aria-invalid={Boolean(error)}
				/>
			)}
			{field.help ? <FieldDescription>{field.help}</FieldDescription> : null}
			{error ? <FieldError>{error}</FieldError> : null}
		</Field>
	);
}
