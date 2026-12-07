import { createTransport, type NodemailerError, type SendMailOptions } from "nodemailer";
import { z } from "zod";
import { IntegrationError } from "./errors";
import type { Connection, DeliveryContext, IntegrationProvider } from "./types";

/** Any mail server: Fastmail, Google Workspace (app password), Microsoft 365, a host's SMTP… */

const configSchema = z.object({
	host: z.string().trim().min(1, "Enter the server's address").max(255),
	port: z.coerce.number().int().min(1).max(65_535).default(587),
	/** "starttls" upgrades a plain connection (port 587); "tls" is TLS from the start (465). */
	security: z.enum(["starttls", "tls", "none"]).default("starttls"),
	username: z.string().trim().min(1, "Enter the username").max(320),
	fromAddress: z.email("Enter the address emails come from"),
	fromName: z.string().trim().max(120).default(""),
});
type Config = z.infer<typeof configSchema>;

const secretsSchema = z.object({
	password: z.string().min(1, "Enter the password").max(1000),
});
type Secrets = z.infer<typeof secretsSchema>;

const TIMEOUT_MS = 20_000;

const transport = ({ config, secrets }: Connection<Config, Secrets>) =>
	createTransport({
		host: config.host,
		port: config.port,
		secure: config.security === "tls",
		requireTLS: config.security === "starttls",
		ignoreTLS: config.security === "none",
		auth: { user: config.username, pass: secrets.password },
		connectionTimeout: TIMEOUT_MS,
		greetingTimeout: TIMEOUT_MS,
		socketTimeout: TIMEOUT_MS,
	});

/** The message as nodemailer takes it: plain text with the PDF attached. */
export function smtpMessage(
	config: Pick<Config, "fromAddress" | "fromName">,
	delivery: DeliveryContext,
): SendMailOptions {
	return {
		from: { name: config.fromName || delivery.senderName, address: config.fromAddress },
		to: delivery.to,
		cc: delivery.cc.length > 0 ? delivery.cc : undefined,
		subject: delivery.subject,
		text: delivery.body,
		attachments: [
			{
				filename: delivery.attachment.fileName,
				content: Buffer.from(delivery.attachment.content),
				contentType: delivery.attachment.contentType,
			},
		],
	};
}

/** Turns nodemailer's error codes into something the user can fix. */
export function smtpError(error: unknown, config: Config): IntegrationError {
	const failure = error as NodemailerError;
	const server = `${config.host}:${config.port}`;
	switch (failure.code) {
		case "EAUTH":
		case "ENOAUTH":
			return new IntegrationError(
				"auth",
				"The mail server didn't accept the username or password. Some providers (Gmail, iCloud) need an app password.",
				{ cause: error },
			);
		case "EDNS":
			return new IntegrationError("config", `Couldn't find the server ${config.host}.`, {
				cause: error,
			});
		case "ETLS":
		case "EREQUIRETLS":
			return new IntegrationError(
				"config",
				`Couldn't set up a secure connection to ${server}. Check the security setting (port 465 uses TLS, 587 uses STARTTLS).`,
				{ cause: error },
			);
		case "ETIMEDOUT":
		case "ECONNECTION":
		case "ESOCKET":
			return new IntegrationError(
				"network",
				`Couldn't connect to ${server}. Check the address, port and your internet connection.`,
				{ cause: error },
			);
		case "EENVELOPE":
			return new IntegrationError(
				failure.recipient ? "provider" : "config",
				failure.recipient
					? `The server refused the recipient ${failure.recipient}.`
					: `The server refused to send from ${config.fromAddress}. Use an address this account may send as.`,
				{ cause: error },
			);
	}
	const reply = failure.response?.trim();
	return new IntegrationError(
		"provider",
		reply ? `The mail server said: ${reply.slice(0, 300)}` : "The mail server refused the message.",
		{ cause: error },
	);
}

export const smtpProvider: IntegrationProvider<Config, Secrets> = {
	info: {
		id: "smtp",
		name: "Email (SMTP)",
		description: "Send from your own mailbox through its mail server.",
		capabilities: ["deliver"],
		deliveryKind: "email",
		fields: [
			{ name: "host", label: "Server", kind: "text", placeholder: "smtp.fastmail.com" },
			{ name: "port", label: "Port", kind: "number", default: 587 },
			{
				name: "security",
				label: "Security",
				kind: "select",
				default: "starttls",
				options: [
					{ value: "starttls", label: "STARTTLS (usually port 587)" },
					{ value: "tls", label: "TLS (usually port 465)" },
					{ value: "none", label: "None (not recommended)" },
				],
			},
			{ name: "username", label: "Username", kind: "text", placeholder: "you@studio.com" },
			{ name: "password", label: "Password", kind: "password", secret: true },
			{ name: "fromAddress", label: "From address", kind: "email", placeholder: "you@studio.com" },
			{
				name: "fromName",
				label: "From name",
				kind: "text",
				optional: true,
				help: "Leave empty to use your business name.",
			},
		],
		setup: [
			"Find your provider's SMTP settings (server, port and security).",
			"Gmail, iCloud and Outlook.com need an app password instead of your normal one.",
		],
		docsUrl: "https://support.google.com/mail/answer/185833",
	},
	configSchema,
	secretsSchema,

	async test(connection) {
		const mailer = transport(connection);
		try {
			await mailer.verify();
		} catch (error) {
			throw smtpError(error, connection.config);
		} finally {
			mailer.close();
		}
		return { account: connection.config.fromAddress };
	},

	async deliver(connection, delivery) {
		const mailer = transport(connection);
		try {
			const sent = await mailer.sendMail(smtpMessage(connection.config, delivery));
			return { id: sent.messageId ?? null };
		} catch (error) {
			throw smtpError(error, connection.config);
		} finally {
			mailer.close();
		}
	},
};
