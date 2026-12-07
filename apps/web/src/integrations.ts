/**
 * Every integration the app ships, for /integrations and its per-service pages. The facts follow
 * the app: packages/integrations (email, Slack, Stripe), apps/desktop/src/main/assistant
 * (ChatGPT, OpenRouter) and apps/desktop/src/main/mcp (Claude). Keep them in step when a
 * provider changes.
 */

export type Category = "email" | "chat" | "payments" | "ai";

export const CATEGORIES: { id: Category; label: string; title: string; body: string }[] = [
	{
		id: "email",
		label: "Email",
		title: "Send invoices by email",
		body: "The PDF attached, from your own address. Reminders for late invoices use the same connection.",
	},
	{
		id: "chat",
		label: "Chat",
		title: "Send invoices in chat",
		body: "For clients you already talk to every day.",
	},
	{
		id: "payments",
		label: "Payments",
		title: "Get paid",
		body: "A pay button on every invoice, and invoices that mark themselves paid.",
	},
	{
		id: "ai",
		label: "AI",
		title: "AI you already pay for",
		body: "An assistant inside the app on your own ChatGPT plan or OpenRouter account, and Claude outside it.",
	},
];

/** Which picture of the integration at work its page shows. */
export type Demo = "email" | "chat" | "payment" | "assistant" | "mcp";

export interface Integration {
	slug: string;
	name: string;
	category: Category;
	/** One line, on cards. */
	summary: string;
	/** The page's headline. */
	headline: string;
	intro: string;
	/** How it connects, as the app's button says it. */
	connect: string;
	/** Extra words people might search for. */
	keywords: string[];
	/** Who the mark belongs to, for the logo. */
	mark: Mark;
	features: { title: string; body: string }[];
	/** Setting it up, in the app. */
	steps: string[];
	/** What it may and may not do, and where its keys live. */
	access: string[];
	/** Facts for the side panel. */
	facts: [string, string][];
	demo: Demo;
	docs?: { label: string; href: string };
	/** Slugs of integrations worth a look next. */
	related: string[];
}

/** A service's mark: an SVG file in assets/integrations, or a Lucide icon when it has none. */
export type Mark =
	| { kind: "svg"; file: string; color?: string }
	| { kind: "icon"; icon: "mail" | "inbox" | "route"; color?: string };

/** Where every key and token lives. */
const KEPT = "kept in your system keychain, never in the workspace file.";

export const INTEGRATIONS: Integration[] = [
	{
		slug: "gmail",
		name: "Gmail",
		category: "email",
		summary: "Send invoices from your Gmail or Google Workspace address.",
		headline: "Send invoices from your Gmail.",
		intro:
			"Sign in with Google and every invoice goes out from your own Gmail or Google Workspace address, with the PDF attached. It's sent through the Gmail API, so it lands in your Sent folder like any email you write.",
		connect: "Sign in with Google",
		keywords: ["google", "workspace", "email", "mail"],
		mark: { kind: "svg", file: "gmail-color" },
		features: [
			{
				title: "From your address",
				body: "Clients see your name and your email, not a no-reply. Replies come straight back to your inbox.",
			},
			{
				title: "The PDF attached",
				body: "The invoice as you issued it, rendered from its locked copy, attached to every email.",
			},
			{
				title: "Reminders in a click",
				body: "Late invoices get a reminder template with the amount still due and, with Stripe, the pay link.",
			},
			{
				title: "On the timeline",
				body: "Each send is recorded on the invoice with who it went to and when.",
			},
		],
		steps: [
			"Open Settings → Integrations and choose Gmail.",
			"Click Sign in with Google and allow sending email in the browser window that opens.",
			"Optionally set a From name; otherwise your business name is used.",
			"Open any issued invoice and click Send. Pick Gmail, check the message, send.",
		],
		access: [
			"Asks only for the gmail.send permission: it can send email, never read it.",
			`The sign-in token is ${KEPT}`,
			"Disconnecting revokes the app's access with Google.",
		],
		facts: [
			["Connects with", "Google sign-in"],
			["Permission", "Send email only"],
			["Sends from", "Your address"],
			["Sent copy", "In Gmail's Sent"],
		],
		demo: "email",
		docs: {
			label: "Manage Google account access",
			href: "https://support.google.com/accounts/answer/13533235",
		},
		related: ["outlook", "stripe", "smtp"],
	},
	{
		slug: "outlook",
		name: "Outlook",
		category: "email",
		summary: "Send from your Outlook, Outlook.com or Microsoft 365 mailbox.",
		headline: "Send invoices from Outlook.",
		intro:
			"Sign in with Microsoft and invoices go out from your Outlook, Outlook.com or Microsoft 365 mailbox through Microsoft Graph, with the PDF attached. Every one lands in your Sent folder.",
		connect: "Sign in with Microsoft",
		keywords: ["microsoft", "365", "hotmail", "outlook.com", "email", "mail"],
		mark: { kind: "icon", icon: "inbox", color: "#0a64c8" },
		features: [
			{
				title: "From your mailbox",
				body: "Work or personal accounts. Clients see the address they already know.",
			},
			{
				title: "The PDF attached",
				body: "The issued invoice, exactly as you locked it, attached to every email.",
			},
			{
				title: "Reminders in a click",
				body: "Overdue invoices start from a reminder template with what's still owed.",
			},
			{
				title: "On the timeline",
				body: "Who it went to and when, recorded on the invoice.",
			},
		],
		steps: [
			"Open Settings → Integrations and choose Outlook.",
			"Click Sign in with Microsoft and approve sending mail.",
			"Open an issued invoice, click Send and pick Outlook.",
		],
		access: [
			"Asks for Mail.Send and your basic profile: it can send mail, never read it.",
			`The sign-in token is ${KEPT}`,
			"Some organisations require an admin to approve new apps first. Microsoft will say so when you sign in.",
		],
		facts: [
			["Connects with", "Microsoft sign-in"],
			["Permission", "Send mail only"],
			["Accounts", "Work and personal"],
			["Sent copy", "In Outlook's Sent"],
		],
		demo: "email",
		docs: {
			label: "Manage app permissions",
			href: "https://support.microsoft.com/account-billing/manage-app-permissions",
		},
		related: ["gmail", "smtp", "stripe"],
	},
	{
		slug: "smtp",
		name: "Email (SMTP)",
		category: "email",
		summary: "Any mailbox with a mail server: Fastmail, iCloud, your host…",
		headline: "Send from any mailbox.",
		intro:
			"If your email has an SMTP server, Invoicing can send through it. Fastmail, iCloud, Proton Bridge, Google Workspace with an app password, Microsoft 365 or your web host's mail: enter the server once and every invoice goes out from your own address.",
		connect: "Server and password",
		keywords: ["email", "mail", "fastmail", "icloud", "proton", "mail server", "host"],
		mark: { kind: "icon", icon: "mail" },
		features: [
			{
				title: "Works with almost anything",
				body: "STARTTLS on 587, TLS on 465, any host. If your mail app can send, so can Invoicing.",
			},
			{
				title: "From your address",
				body: "Your From address and name, so replies come back to you.",
			},
			{
				title: "The PDF attached",
				body: "Plain-text message with the invoice PDF, which every mail client shows properly.",
			},
			{
				title: "Checked on connect",
				body: "The app signs in to the server before saving, and tells you what to fix if it can't.",
			},
		],
		steps: [
			"Find your provider's SMTP settings (server, port, security). Many need an app password.",
			"Open Settings → Integrations → Email (SMTP) and enter them with your From address.",
			"Invoicing tests the connection, then it's ready in every invoice's Send dialog.",
		],
		access: [
			`Your password is ${KEPT}`,
			"Mail goes straight from your computer to your mail server; nothing passes through us.",
		],
		facts: [
			["Connects with", "SMTP server"],
			["Security", "STARTTLS or TLS"],
			["Sends from", "Your address"],
			["Cost", "Free"],
		],
		demo: "email",
		related: ["gmail", "resend", "outlook"],
	},
	{
		slug: "resend",
		name: "Resend",
		category: "email",
		summary: "Email API for sending from your own domain.",
		headline: "Send from your domain with Resend.",
		intro:
			"Resend sends email from a domain you've verified, like billing@yourstudio.com. Sign in with Resend, or paste an API key, and invoices go out through it with the PDF attached.",
		connect: "Sign in with Resend or an API key",
		keywords: ["email", "domain", "api"],
		mark: { kind: "svg", file: "resend" },
		features: [
			{
				title: "Your domain",
				body: "Send as billing@ or hello@ on a domain you own, with proper deliverability.",
			},
			{
				title: "Sending only",
				body: "Sign-in asks for nothing but permission to send. A pasted key works too.",
			},
			{
				title: "The PDF attached",
				body: "Every invoice and reminder carries the issued PDF.",
			},
			{
				title: "Clear errors",
				body: "An unverified domain or a spent quota is explained in plain words, with what to do.",
			},
		],
		steps: [
			"Verify your sending domain in Resend → Domains.",
			"Open Settings → Integrations → Resend and enter the address to send from.",
			"Click Sign in with Resend, or paste an API key (re_…).",
		],
		access: [
			"Sign-in asks only for emails:send. Its tokens refresh every 15 minutes.",
			`Tokens and keys are ${KEPT}`,
			"Disconnecting revokes the sign-in with Resend.",
		],
		facts: [
			["Connects with", "Sign-in or API key"],
			["Permission", "Send email only"],
			["Sends from", "Your domain"],
			["Needs", "A verified domain"],
		],
		demo: "email",
		docs: {
			label: "Resend: managing domains",
			href: "https://resend.com/docs/dashboard/domains/introduction",
		},
		related: ["smtp", "gmail", "stripe"],
	},
	{
		slug: "slack",
		name: "Slack",
		category: "chat",
		summary: "Post the invoice PDF with a message to a channel or a person.",
		headline: "Send invoices in Slack.",
		intro:
			"Plenty of clients live in a shared Slack channel. Sign in with Slack and send the invoice where the conversation already is: the PDF and your message, in a channel you're in or as a direct message.",
		connect: "Sign in with Slack",
		keywords: ["chat", "message", "channel", "dm"],
		mark: { kind: "svg", file: "slack-color" },
		features: [
			{
				title: "Channels and people",
				body: "Pick any channel you're in, a shared Slack Connect channel, or a direct message.",
			},
			{
				title: "PDF and message together",
				body: "The invoice PDF is uploaded with your text, so it previews right in the conversation.",
			},
			{
				title: "Posted as you",
				body: "It comes from you, not a bot, so it reads like you sent it yourself.",
			},
			{
				title: "Your own Slack app, if you prefer",
				body: "A bot token from an app you made works too, for workspaces that don't allow new apps.",
			},
		],
		steps: [
			"Open Settings → Integrations → Slack and click Sign in with Slack.",
			"Pick your workspace and allow the app. Workspaces that require approval will ask an admin.",
			"Open an issued invoice, click Send, choose Slack and pick the channel or person.",
		],
		access: [
			"Can post messages and files, list channels and people, and open direct messages. It can't read your messages.",
			`The token is ${KEPT}`,
			"Slack ends sign-ins left unused for 30 days; the app then asks you to reconnect.",
		],
		facts: [
			["Connects with", "Slack sign-in"],
			["Sends to", "Channels and DMs"],
			["Posts as", "You"],
			["Reads messages", "No"],
		],
		demo: "chat",
		docs: {
			label: "Slack: apps and permissions",
			href: "https://api.slack.com/authentication/basics",
		},
		related: ["gmail", "stripe", "outlook"],
	},
	{
		slug: "stripe",
		name: "Stripe",
		category: "payments",
		summary: "Card payment links that mark invoices paid.",
		headline: "A pay button on every invoice.",
		intro:
			"Connect Stripe and any issued invoice can get a payment link for the amount due. It goes into the email you send, the client pays by card, and Invoicing records the payment and marks the invoice paid. No webhooks, no server, nothing to keep running.",
		connect: "Restricted API key",
		keywords: ["payments", "card", "pay", "payment link", "checkout"],
		mark: { kind: "svg", file: "stripe", color: "#635bff" },
		features: [
			{
				title: "Links for the amount due",
				body: "One click makes a Stripe payment link in the invoice's currency, for what's still owed.",
			},
			{
				title: "Paid, automatically",
				body: "Payments are recorded once each and the invoice moves to paid. Part payments too.",
			},
			{
				title: "In every email",
				body: "The link is filled into your message and reminder templates, so clients pay from the email.",
			},
			{
				title: "Try it in test mode",
				body: "Use a test key first and pay with Stripe's test cards before going live.",
			},
		],
		steps: [
			"In the Stripe Dashboard, open Developers → API keys → Create restricted key.",
			"Allow Products, Prices and Payment Links: Write, and Checkout Sessions: Read. Leave the rest at None.",
			"Paste the key in Settings → Integrations → Stripe.",
			"Open an issued invoice and click Payment link.",
		],
		access: [
			"A restricted key only reaches what you allowed: payment links and their checkouts. It can't move money out.",
			`The key is ${KEPT}`,
			"A desktop app can't receive webhooks, so it asks Stripe instead: when it starts, every 15 minutes, and when you open the invoice.",
		],
		facts: [
			["Connects with", "Restricted key"],
			["Payment methods", "Cards and more"],
			["Status sync", "Every 15 minutes"],
			["Fees", "Stripe's own"],
		],
		demo: "payment",
		docs: {
			label: "Stripe: restricted API keys",
			href: "https://docs.stripe.com/keys#create-restricted-api-secret-key",
		},
		related: ["gmail", "slack", "chatgpt"],
	},
	{
		slug: "chatgpt",
		name: "ChatGPT",
		category: "ai",
		summary: "Run the built-in assistant on your ChatGPT Plus, Pro or Business plan.",
		headline: "The assistant, on the ChatGPT plan you already have.",
		intro:
			"Sign in with ChatGPT and the assistant inside Invoicing runs on your own plan: Plus, Pro or Business. No API key, no second subscription, no bill from us. Ask it to invoice last month's work, turn a timesheet into line items, or tell you who owes you money.",
		connect: "Sign in with ChatGPT",
		keywords: ["openai", "gpt", "ai", "assistant", "subscription"],
		mark: { kind: "svg", file: "openai" },
		features: [
			{
				title: "Uses your plan",
				body: "Requests count toward your ChatGPT plan, within a weekly limit you set for this app at chatgpt.com.",
			},
			{
				title: "Works with your books",
				body: "It looks up clients, invoices, saved items and tax rates, and creates clients and drafts for you.",
			},
			{
				title: "Reads what you attach",
				body: "Drop in a timesheet, a contract PDF or a screenshot and it turns them into invoice lines.",
			},
			{
				title: "Asks before it changes anything",
				body: "Every new client, draft or issued invoice waits for your OK, unless you turn on auto-approve.",
			},
		],
		steps: [
			"Open the assistant (or Settings → Assistant) and choose ChatGPT.",
			"Click Sign in with ChatGPT and approve Invoicing in your browser.",
			"Set how much of your plan the app may use at chatgpt.com/settings/usage.",
			"Pick a model your plan offers and start asking.",
		],
		access: [
			"Your messages, attachments and the records the assistant looks up are sent to OpenAI to answer you, and to nobody else.",
			`Sign-in tokens are ${KEPT}`,
			"Requests run in the app's main process; the window never sees your tokens.",
		],
		facts: [
			["Connects with", "ChatGPT sign-in"],
			["Plans", "Plus, Pro, Business"],
			["Extra cost", "None"],
			["Changes need", "Your approval"],
		],
		demo: "assistant",
		docs: { label: "Manage usage for apps", href: "https://chatgpt.com/settings/usage" },
		related: ["openrouter", "claude", "stripe"],
	},
	{
		slug: "openrouter",
		name: "OpenRouter",
		category: "ai",
		summary: "Claude, GPT, Gemini and hundreds more on your own OpenRouter account.",
		headline: "Any model you like, on your own account.",
		intro:
			"OpenRouter is one account for hundreds of models: Claude, GPT, Gemini, Llama, Mistral and more. Connect it and the assistant inside Invoicing runs on the model you pick, billed to your OpenRouter account at their prices. Claude Sonnet is the default.",
		connect: "Connect with OpenRouter or a key",
		keywords: ["ai", "assistant", "claude", "gemini", "gpt", "llama", "mistral", "models"],
		mark: { kind: "icon", icon: "route" },
		features: [
			{
				title: "Hundreds of models",
				body: "Switch models any time from the assistant's picker, each marked with who makes it.",
			},
			{
				title: "Your account, your limits",
				body: "Pay as you go on your own balance; the app shows what you've used and what's left.",
			},
			{
				title: "Images and PDFs",
				body: "Models that read files can turn a timesheet, contract or screenshot into invoice lines.",
			},
			{
				title: "Asks before it changes anything",
				body: "New clients, drafts and issued invoices wait for your approval, unless you turn on auto-approve.",
			},
		],
		steps: [
			"Open the assistant (or Settings → Assistant) and choose OpenRouter.",
			"Click Connect and approve in your browser, or paste a key from openrouter.ai/keys.",
			"Pick a model and start asking.",
		],
		access: [
			"Your messages, attachments and the records the assistant looks up go to OpenRouter and the model's maker to answer you.",
			`The key is ${KEPT}`,
			"Set a spending limit on the key at openrouter.ai to cap what the app can use.",
		],
		facts: [
			["Connects with", "OpenRouter sign-in"],
			["Models", "Hundreds"],
			["Billing", "Your account"],
			["Default", "Claude Sonnet"],
		],
		demo: "assistant",
		docs: { label: "OpenRouter keys", href: "https://openrouter.ai/keys" },
		related: ["chatgpt", "claude", "gmail"],
	},
	{
		slug: "claude",
		name: "Claude",
		category: "ai",
		summary: "Create invoices from Claude Desktop or Claude Code through the app's MCP server.",
		headline: "Make invoices from Claude.",
		intro:
			"Invoicing runs a small MCP server on your computer, so the AI you already use can work with your invoices. Ask Claude to bill a client for this week's work and the draft appears in the app, with a card in the chat to issue it, download the PDF or open it in Invoicing.",
		connect: "Local MCP server",
		keywords: ["ai", "mcp", "anthropic", "claude code", "claude desktop", "assistant"],
		mark: { kind: "svg", file: "anthropic", color: "#d97757" },
		features: [
			{
				title: "From the chat you already use",
				body: "Claude Desktop, Claude Code, or any app that speaks MCP. No extra subscription.",
			},
			{
				title: "The same tools as the assistant",
				body: "Look up clients and invoices, create clients, drafts and saved items, issue, and save PDFs.",
			},
			{
				title: "An invoice card in the chat",
				body: "In Claude Desktop, results show as a card with Issue, Download PDF, Send and Show in Invoicing.",
			},
			{
				title: "The app keeps up",
				body: "Changes appear in the open window right away, with a note saying Claude made them.",
			},
		],
		steps: [
			"Open Settings → Claude & MCP and turn on Let MCP apps use Invoicing.",
			"Claude Code: copy the command and run it in your terminal.",
			"Claude Desktop: copy the config into claude_desktop_config.json and restart Claude.",
			"Ask Claude to invoice someone. Keep Invoicing open while you do.",
		],
		access: [
			"Off until you turn it on. It listens on 127.0.0.1 only, so nothing outside your computer can reach it.",
			"Every client needs the access token, kept in your keychain. Resetting it disconnects every app at once.",
			"Writes are marked as such, so Claude asks you before it creates or issues anything. Sending, payments, voiding and deleting stay in the app.",
		],
		facts: [
			["Protocol", "MCP over HTTP"],
			["Listens on", "127.0.0.1 only"],
			["Clients", "Claude and other MCP apps"],
			["Default", "Off"],
		],
		demo: "mcp",
		docs: {
			label: "About the Model Context Protocol",
			href: "https://modelcontextprotocol.io",
		},
		related: ["chatgpt", "openrouter", "stripe"],
	},
];

export const integration = (slug: string): Integration => {
	const found = INTEGRATIONS.find((item) => item.slug === slug);
	if (!found) throw new Error(`Unknown integration ${slug}`);
	return found;
};

export const categoryOf = (id: Category) => CATEGORIES.find((category) => category.id === id);
