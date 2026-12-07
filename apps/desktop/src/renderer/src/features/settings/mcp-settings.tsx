import { Alert, AlertDescription } from "@dawnstudio/ui/components/alert";
import { Button } from "@dawnstudio/ui/components/button";
import { Input } from "@dawnstudio/ui/components/input";
import { Label } from "@dawnstudio/ui/components/label";
import {
	Panel,
	PanelBody,
	PanelFooter,
	PanelHeader,
	PanelLabel,
	PanelTitle,
	RowList,
} from "@dawnstudio/ui/components/panel";
import { Switch } from "@dawnstudio/ui/components/switch";
import { Check, CircleAlert, CircleCheck, Copy, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { McpSetupTarget, McpStatus } from "../../../../shared/contract";
import { formatTimestamp } from "../../lib/format";
import { showSaveError } from "../../lib/forms";
import { useRpcMutation, useRpcQuery } from "../../lib/queries";
import { rpc } from "../../lib/rpc";

const MASK = "••••••••";

/** Settings → Claude & MCP: the local MCP endpoint and how to set Claude up with it. */
export function McpSettings() {
	const { data: status } = useRpcQuery("mcp.status");
	if (!status) return null;
	return (
		<>
			<ConnectionPanel status={status} />
			{status.enabled ? <SetupPanel status={status} /> : null}
			<AbilitiesPanel />
			{status.enabled ? <PortPanel status={status} /> : null}
		</>
	);
}

function ConnectionPanel({ status }: { status: McpStatus }) {
	const setEnabled = useRpcMutation("mcp.setEnabled", ["mcp"]);
	const label = !status.enabled
		? "Off"
		: status.running
			? status.lastUsedAt
				? `Last used ${formatTimestamp(status.lastUsedAt)}`
				: "Waiting for an app"
			: "Not running";
	return (
		<Panel>
			<PanelHeader>
				<PanelTitle>MCP server</PanelTitle>
				<PanelLabel>{label}</PanelLabel>
			</PanelHeader>
			<PanelBody className="flex items-center gap-4">
				<Label
					htmlFor="mcp-enabled"
					className="flex min-w-0 flex-1 flex-col items-start gap-0.5 font-normal"
				>
					<span className="text-[0.9375rem]">Let MCP apps use Invoicing</span>
					<span className="text-sm text-muted-foreground">
						Claude can then look up your clients and invoices, create and issue invoices and save
						PDFs, from a chat or a terminal, while Invoicing is open. Only apps on this computer
						that have the token can connect.
					</span>
				</Label>
				<Switch
					id="mcp-enabled"
					checked={status.enabled}
					disabled={setEnabled.isPending}
					onCheckedChange={(enabled) =>
						setEnabled.mutate({ enabled }, { onError: (error) => showSaveError(error) })
					}
				/>
			</PanelBody>
			{status.enabled && status.error ? (
				<Alert variant="destructive">
					<CircleAlert />
					<AlertDescription>{status.error}</AlertDescription>
				</Alert>
			) : null}
		</Panel>
	);
}

function SetupPanel({ status }: { status: McpStatus }) {
	const [resetting, setResetting] = useState(false);
	const reset = async () => {
		setResetting(true);
		try {
			await rpc("mcp.resetToken");
			toast.success("New token created", {
				description: "Copy the setup again into every app that used the old one.",
			});
		} catch (error) {
			showSaveError(error);
		} finally {
			setResetting(false);
		}
	};
	const header = `"Authorization: Bearer ${MASK}"`;
	return (
		<Panel>
			<PanelHeader>
				<PanelTitle>Set up Claude</PanelTitle>
				{status.running ? (
					<PanelLabel className="inline-flex items-center gap-1 text-success">
						<CircleCheck className="size-3.5" />
						{status.url}
					</PanelLabel>
				) : null}
			</PanelHeader>
			<PanelBody className="py-1">
				<RowList>
					<SetupRow
						title="Claude Code"
						description="Run this once in a terminal. Every Claude Code session can then use Invoicing."
						preview={`claude mcp add --transport http --scope user ${status.serverName} ${status.url} --header ${header}`}
						target="claude-code"
						copyLabel="Copy command"
					/>
					<SetupRow
						title="Claude Desktop"
						description={
							<>
								In Claude, open Settings → Developer → Edit Config, add this to{" "}
								<code className="text-xs">claude_desktop_config.json</code> (merge it into{" "}
								<code className="text-xs">mcpServers</code> if you have other servers), then restart
								Claude. Needs Node.js.
							</>
						}
						preview={`"${status.serverName}": { "command": "npx", "args": ["-y", "mcp-remote", "${status.url}", …] }`}
						target="claude-desktop"
						copyLabel="Copy config"
					/>
					<SetupRow
						title="Other MCP apps"
						description="Add a Streamable HTTP server with this URL, sending the token as a bearer token in the Authorization header."
						preview={`${status.url}  ·  Authorization: Bearer ${MASK}`}
						target="token"
						copyLabel="Copy token"
					/>
				</RowList>
			</PanelBody>
			<PanelFooter className="flex items-start gap-4">
				<span className="flex-1">
					The token is kept in your system keychain and is copied straight to the clipboard; it's
					never shown. Treat it like a password: anything holding it can read your invoicing data
					and create drafts while the app is open.
				</span>
				<Button size="sm" variant="ghost" disabled={resetting} onClick={() => void reset()}>
					Reset token
				</Button>
			</PanelFooter>
		</Panel>
	);
}

function SetupRow({
	title,
	description,
	preview,
	target,
	copyLabel,
}: {
	title: string;
	description: React.ReactNode;
	preview: string;
	target: McpSetupTarget;
	copyLabel: string;
}) {
	const [copied, setCopied] = useState(false);
	const copy = async () => {
		try {
			await rpc("mcp.copySetup", { target });
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
			toast.success("Copied, with the token");
		} catch (error) {
			showSaveError(error);
		}
	};
	return (
		<li className="flex flex-col gap-2">
			<div className="flex min-h-8 items-center gap-2">
				<span className="font-medium">{title}</span>
				<Button size="sm" variant="outline" className="ml-auto" onClick={() => void copy()}>
					{copied ? <Check /> : <Copy />}
					{copyLabel}
				</Button>
			</div>
			<div className="text-sm text-muted-foreground">{description}</div>
			<code className="block overflow-x-auto rounded-md bg-muted px-2.5 py-2 font-mono text-xs whitespace-pre text-muted-foreground">
				{preview}
			</code>
		</li>
	);
}

const CAN = [
	"Look up your business details, clients, invoices, saved items, tax rates and reports",
	"Create clients, draft invoices and saved items, and change drafts",
	"Issue drafts and save their PDFs",
	"Show invoices as cards with Issue, Download PDF, Send and Open buttons",
];
const CANNOT = [
	"Send invoices itself (Send opens the app)",
	"Record payments",
	"Delete or void anything",
];

function AbilitiesPanel() {
	return (
		<Panel>
			<PanelHeader>
				<PanelTitle>What Claude can do</PanelTitle>
				<PanelLabel>In the open workspace</PanelLabel>
			</PanelHeader>
			<PanelBody className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
				<ul className="flex flex-col gap-1.5">
					{CAN.map((line) => (
						<li key={line} className="flex gap-2">
							<Check className="mt-0.5 size-3.5 shrink-0 text-success" />
							{line}
						</li>
					))}
				</ul>
				<ul className="flex flex-col gap-1.5">
					{CANNOT.map((line) => (
						<li key={line} className="flex gap-2 text-muted-foreground">
							<X className="mt-0.5 size-3.5 shrink-0" />
							{line}
						</li>
					))}
				</ul>
			</PanelBody>
			<PanelFooter>
				Claude works in the workspace open in the app; switch workspaces here to point it at
				another. It asks you before each change, and what it changes shows up here straight away.
				Cards need an app that shows MCP Apps, like Claude Desktop.
			</PanelFooter>
		</Panel>
	);
}

function PortPanel({ status }: { status: McpStatus }) {
	const setPort = useRpcMutation("mcp.setPort", ["mcp"]);
	const [value, setValue] = useState(String(status.port));
	const parsed = Number(value);
	const valid = Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65_535;
	const save = (port: number | null) =>
		setPort.mutate(
			{ port },
			{
				onSuccess: (next) => {
					setValue(String(next.port));
					toast.success(`Now on port ${next.port}`, {
						description: "Copy the setup again into the apps you use.",
					});
				},
				onError: (error) => showSaveError(error),
			},
		);
	return (
		<Panel>
			<PanelHeader>
				<PanelTitle>Port</PanelTitle>
			</PanelHeader>
			<PanelBody className="flex items-center gap-4">
				<Label
					htmlFor="mcp-port"
					className="flex min-w-0 flex-1 flex-col items-start gap-0.5 font-normal"
				>
					<span className="text-[0.9375rem]">Local port</span>
					<span className="text-sm text-muted-foreground">
						Change it only if another app already uses {status.port}. The default is{" "}
						{status.defaultPort}.
					</span>
				</Label>
				<Input
					id="mcp-port"
					inputMode="numeric"
					className="w-24 font-mono"
					value={value}
					onChange={(event) => setValue(event.target.value.replace(/\D/g, "").slice(0, 5))}
				/>
				<Button
					size="sm"
					variant="outline"
					disabled={!valid || parsed === status.port || setPort.isPending}
					onClick={() => save(parsed)}
				>
					Save
				</Button>
				{status.port !== status.defaultPort ? (
					<Button size="sm" variant="ghost" onClick={() => save(null)}>
						Reset
					</Button>
				) : null}
			</PanelBody>
		</Panel>
	);
}
