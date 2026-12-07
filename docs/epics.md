# Invoicing — features, user paths and epics

The product definition behind `PLAN.md`. Epics are the units that go into Linear (project **Invoicing**). Each epic lists its features; each feature becomes an issue under the epic.

_Last updated 2026-11-23._

Status: ✅ done · 🟡 partly done · ⬜ not started · 🔮 later (needs a signed app, a backend or a decision) · ❌ not possible

## User paths (the ideal app)

1. **First invoice in five minutes.** Install → open (unsigned first-launch steps) → set up the business (name, address, logo, currency, numbering, bank account) → add a client → create an invoice → add lines → preview → issue → export PDF → send → mark paid when the money arrives.
2. **Monthly repeat.** Open a client → "New invoice from last" → adjust hours/quantities (or paste a timesheet) → issue → send. Under a minute.
3. **Getting paid / chasing.** Dashboard shows what is outstanding and overdue, per currency → open an overdue invoice → send a reminder → record the payment (full or partial) → the invoice moves to Paid.
4. **Fixing a mistake.** Issued invoices are locked → void it (with a reason) or issue a credit note → duplicate as a draft → correct → reissue. The timeline shows what happened.
5. **Month / year end.** Filter invoices by period → see totals, tax per rate and revenue per client → export CSV + a zip of the PDFs for the accountant.
6. **Rebranding.** Change logo, accent colour, font or template → the preview updates. Drafts use the new look; issued invoices keep the look they were issued with.
7. **New computer / safety.** Automatic backups run in the background → export a backup → install on a new machine → import → everything is back, numbering continues.
8. **Staying up to date.** The app checks for updates → Windows/Linux update in place, macOS shows a download link until signed.
9. **Discovering the app.** Landing page → screenshots and features → download for your platform → first-launch instructions.

## Epics

### E1 · Onboarding & business profile ✅

Set up once, never retype your own details.

- ✅ Two-step welcome: business details, then payment account
- ✅ Business profile: legal name, address, tax ID, email, phone, default currency, payment terms
- ✅ Invoice numbering pattern with a live "next number" preview
- ✅ Logo upload (PNG, JPG, WebP, SVG ≤ 2 MB) in settings and setup step 2; files are content-addressed and never deleted, so issued invoices keep their logo
- 🔮 Logo crop and a separate dark-background variant
- ✅ Payment accounts: add, edit, default, archive
- ✅ Tax rates: add, edit, default, archive (generic, no jurisdiction)
- ✅ Workspaces (like Linear): one per business, e.g. Personal and a company. Each is its own database file with its own profile (the issuer on its invoices), clients, invoices, accounts, tax rates and numbering. Switcher at the top of the sidebar; create, rename, delete (file goes to the Trash). The pre-workspace database became the first workspace, unmoved
- ✅ Workspace avatar: a square image (PNG, JPG, WebP, SVG ≤ 2 MB) uploaded in Settings → General, shown instead of the initials in the sidebar, switcher, command palette and assistant welcome. Stored like logos (content-addressed), referenced from `workspaces.json`, and carried in backup manifests so "restore as new" keeps it

### E2 · Clients ✅

Never retype a client's details.

- ✅ Client list with search and archived filter
- ✅ Client create / edit / archive / restore
- ✅ Billing defaults: currency, payment terms, private notes
- ✅ Client overview: outstanding, billed, paid and overdue per currency; invoice count and last invoice date
- ✅ Client's invoice list with Open / Overdue / Paid / Void status (rows link to invoices once E3 adds the invoice page)
- ✅ Other contacts per client (name + email), to be CC'd on invoice emails (E6)
- ✅ Import clients from CSV: comma/semicolon/tab, common header names, per-row errors, existing names skipped
- ✅ Client list as a table like the invoice list: tabs (Active, Owing, Overdue, Archived, All) with counts, search (/), currency filter, per-client invoices / last invoiced / outstanding (red when overdue), J/K and Enter, selection with bulk archive or restore (A)

### E3 · Invoice editor ✅

Create a correct invoice quickly with a live preview.

- ✅ New draft (from Invoices or a client page): pick client → prefills currency, terms, payment account; changing client or currency re-applies them
- ✅ Line items: add, remove, reorder (drag), description, quantity, unit, rate, tax rate
- ✅ Invoice-level discount (amount or percent), notes, terms, issue/due dates (moving the issue date keeps the terms)
- ✅ Totals panel: subtotal, discount, tax summary per rate, total
- ✅ Autosave drafts (0.6 s after typing, and on leaving); Saved / Saving / Not saved states; fields that don't parse are highlighted and block saving
- ✅ Live preview beside the form, from `@dawnstudio/invoice-templates` (the same component the PDF will use)
- ✅ Saved items catalog: Items page (search, edit, archive) with description, unit, rate, currency and tax; "From items" in the editor fills a line (rate only carries over in the same currency); bookmark button saves a line as an item
- 🔮 Timesheet lines: paste or import tracked hours (CSV). Postponed (2026-11-18): not needed for now

### E4 · Issuing & invoice lifecycle ✅

Issued invoices are legal documents: numbered, frozen, auditable.

- ✅ Issue flow: confirm dialog (or a list of what's missing), assign number, write snapshot, lock
- ✅ Read-only issued invoice view rendered from the snapshot (with the logo it was issued with); "Void" stamp on voided invoices
- ✅ Record payments (full and partial, date, method, note); balance due; "Partly paid" status; client totals count part payments. Invoices marked paid before this got one full payment in the migration
- ✅ Mark as paid today (one payment for the balance); remove a payment to undo it (a paid invoice reopens)
- ✅ Void with an optional reason (only without payments; the number is never reused)
- ✅ Duplicate (any status) into a new draft; delete drafts
- ✅ Activity timeline from `invoice_events`
- 🔮 Credit notes linked to the original invoice

### E5 · Branding, templates & PDF ✅

Invoices that look like your studio, identical on screen and in the PDF.

- ✅ `packages/invoice-templates`: Classic, Modern and Minimal (React, shared by the live preview and the PDF); shared parts in `parts.tsx`
- ✅ Branding settings: template cards with live previews of your invoice, accent colour (swatches + any hex), font (sans / serif / mono), logo left or right, footer text
- ✅ PDF export via a hidden window on the `/print/:id` route + `printToPDF`; A4 / Letter (paper size is part of branding)
- ✅ Save dialog opening in the last-used folder (or one set in Settings), file name pattern (`{number} {client}`, `{date}`), "Show in Finder" after saving, "Exported …" in the activity
- ✅ Snapshot stores the branding (template id, colour, font, paper, footer); older snapshots get defaults for newer fields; template ids are never reshaped, new looks get new ids
- ✅ Print… (system print dialog, same rendering as the PDF)
- ✅ 15 templates: Classic, Modern, Minimal, Statement, Sidebar, Banner, Bold, Letterhead, Corporate, Ledger, Editorial, Boxed, Geometric, Compact, Receipt. All use the accent, font, logo position and paper size; text in the accent colour is darkened when the accent is too light to read on white, and text on accent fills turns dark or white to match

### E6 · Sending & sharing ✅

Get the invoice to the client with as little friction as possible, without integrations.

- ✅ "Send" action: PDF written to an outbox, then an Apple Mail draft with it attached (macOS, via AppleScript; needs the Automation permission once) or the default email app via mailto (all platforms) with the PDF shown in the file manager. To = client email, CC = the client's other contacts (toggle each)
- ✅ Email templates in Settings (invoice and payment reminder) with variables `{client.name}`, `{client.contact}`, `{invoice.number}`, `{invoice.total}`, `{invoice.balance}`, `{invoice.dueDate}`, `{business.name}`
- ✅ Copy invoice summary to clipboard (number, amount, due date, payment details)
- ✅ "Mark as sent" after the email opens records it in the activity (the app can't see the email client); overdue invoices get "Send reminder" with the reminder template

### E7 · Invoice management ✅

Find any invoice and know its state at a glance.

- ✅ Invoice list: status, client, number, dates, amount, currency; outstanding total per currency for the current view
- ✅ Status tabs with counts (All, Drafts, Open, Overdue, Paid, Void), filters for client, period (this/last month, quarter, year) and currency, search by number, client or line item text; filters live in the URL so Back keeps them
- ✅ Overdue derived from due date, with "due in N days" / "N days overdue" labels
- ✅ Bulk actions with a selection bar: mark paid today, export PDFs to a folder (drafts skipped, existing files never overwritten)
- ✅ Keyboard (TanStack Hotkeys, `lib/hotkeys.ts`): J/K or arrows, Enter open, X select, ⌘A all, Esc clear, / search, P mark paid, E export; global C new invoice, G then D/I/C/T/R to navigate, ⌘, settings, ? shortcuts sheet

### E8 · Dashboard & reports ✅

Know how the business is doing without a spreadsheet.

- ✅ Outstanding and overdue, per currency (currency switcher when there's more than one; amounts in different currencies are never added together)
- ✅ Received this month / year, received per month chart (last 12 months, hover shows received and invoiced)
- ✅ Revenue per client (Reports page: invoiced by issue date, received by payment date, still owed)
- ✅ Tax summary per rate for a period, including untaxed sales
- ✅ Export CSV (invoices, payments, line items) and a zip of PDFs for a period
- 🔮 Custom date ranges (presets only for now: this/last month, quarter, year)

### E9 · Data safety & portability ✅

Local-first means the user's data must never be lost.

- ✅ Automatic backups per workspace (`userData/backups/<workspace>/`): daily (checked at launch and hourly) and on quit / switching away when the data changed; the last 14 kept. Format: a `.invoicingbackup` zip with a `VACUUM INTO` snapshot, the logos and a manifest
- ✅ Manual backup ("Back up now", "Save backup as…") and restore from the list or a file: the backup is unpacked, integrity-checked and migrated on a temp copy, then previewed (business, clients, invoices) before restoring as a new workspace or replacing the open one (which is backed up first and put back if the restore won't open)
- ✅ Show the data folder; open in Finder
- ✅ Migration safety: a snapshot before pending migrations run on existing data (a failed backup stops the upgrade); data from a newer app version is refused instead of opened
- 🔮 Encrypted backups

### E10 · App shell & experience ✅

A fast, keyboard-friendly, native-feeling desktop app.

- ✅ Sidebar layout, light/dark following the OS
- ✅ Redesign: own brand (lime #8FFF4A, Be Vietnam Pro, rounded buttons; the user rejected pill buttons) on a Linear-inspired layout; glass sidebar (macOS vibrancy, Windows 11 acrylic), blurred sticky header and overlays, inset content card, status icons, Lucide icons throughout, "New invoice" button in the sidebar
- ✅ Command palette (⌘K): searches invoices and clients, recent invoices, actions (new invoice/client, back up, restore, shortcuts), navigation, appearance, switching workspaces
- ✅ Keyboard shortcuts: app-wide set and `?` sheet (see E7); invoice shortcuts: ⌘S save now, ⌘L add a line, ⌘↵ issue, ⌘D duplicate; on issued invoices P record payment, S send, ⌘P print, ⌘E export PDF
- ✅ Native menus: macOS app menu (About, Settings ⌘,), File (New Invoice ⌘N, New Client ⇧⌘N, backups, data folder), Edit, View (Command Palette ⌘K, Appearance, zoom, full screen), Go (⌘1–5), Window, Help (Keyboard Shortcuts ⌘/); a menu bar on Windows/Linux. Menu items send commands to the window
- ✅ Settings as their own area, Linear-style: the sidebar switches to settings sections (workspace: General, Business, Invoices, Invoice design, Payment accounts, Tax rates, Email; app: Appearance, Keyboard shortcuts, Data & backups), one page each at `/settings/:section`; "‹ Settings" or Esc goes back to where you were
- ✅ Ten colour palettes (Lime default, Mint, Teal, Sky, Indigo, Violet, Rose, Coral, Amber, Mono): accent plus neutrals tinted to match, in light and dark (`packages/ui/src/styles/palettes.css`); saved per computer and applied before first paint; also in ⌘K
- ✅ Theme override (match system / light / dark) in Settings → Appearance, the View menu and the palette; saved per computer in `preferences.json` and applied natively (`nativeTheme.themeSource`), so vibrancy and the page follow it
- ✅ App icon (`build/icon.svg` → `icon.png`, also the Dock icon in development); the window remembers its size, position and maximized state
- ✅ Empty, loading and error states: first-run dashboard checklist, not-found screens for invoices and clients, "couldn't load" with retry on the dashboard, reports and app start, a crash screen per route that keeps the sidebar
- ✅ Resizable sidebar and assistant panel: drag the edge (or focus it and use the arrow keys), double-click to reset; widths remembered on this computer, capped so the screen between them keeps at least 460 px

### E11 · Distribution & updates ✅

Installable on macOS, Windows and Linux without an Apple Developer account.

- ✅ Unsigned macOS `.dmg` + `.zip`, Apple silicon and Intel as separate builds (one Mac builds both: better-sqlite3's Node-API prebuilds need no rebuild, `npmRebuild: false`)
- ✅ Windows NSIS installer (unsigned, x64) and Linux AppImage + `.deb` (x64); each package carries only its OS's SQLite binaries
- ✅ Release pipeline (`.github/workflows/release.yml`): every push to `main` whose `apps/desktop/package.json` version has no published release lints/tests, creates one draft release, uploads the macOS, Windows and Linux builds and publishes it (tagging the commit `v<version>`); pushes without a version bump skip it. Steps in `docs/releasing.md`
- ✅ Updates via electron-updater from GitHub Releases: Windows and AppImage download in the background and install on restart; macOS (unsigned) and `.deb` show "update available" with a link to the release. Checked 15 s after launch and every 6 hours, or from _Check for Updates…_ (app/Help menu) and Settings → About; a toast and a sidebar notice when one is found. A git-ignored `dev-app-update.yml` turns it on in development
- 🔮 Developer ID signing + notarization, macOS auto-update

### E12 · Landing page ✅

Astro site in `apps/web`, sharing the app's design tokens and motion presets from `@dawnstudio/ui`. Settings (domain, GitHub repo) in `apps/web/src/site.ts`.

- ✅ dawn.studio-style home page with live demos built on Motion: an invoice that writes, issues and gets paid in the hero; an invoice design playground (template, accent, font); an invoice list that changes status on its own; a hoverable revenue chart; a self-typing ⌘K; a palette picker that recolours the whole site with the app's ten palettes (remembered). Numbered sections, count-up stats, a currency marquee, a tour of real app screenshots, and a site-wide ⌘K menu. Reduced motion respected
- ✅ Light and dark site: follows the system until the visitor picks one (header toggle, ⌘K, or the switch next to the palettes); remembered and applied before first paint; the tour shows the matching screenshots
- ✅ GitHub star count next to the header GitHub link (fetched in the browser, cached an hour; shown only above 500 stars; hidden while the repo is private or GitHub is unreachable)
- ✅ Download page: reads the latest GitHub release in the browser, highlights the visitor's platform, lists every build with sizes, falls back to the releases page; first-launch steps for unsigned macOS/Windows builds and Linux
- ✅ SEO: canonical URLs, Open Graph/Twitter cards (`public/og.png`), JSON-LD, sitemap, robots.txt, favicons; 404 page (noindex)
- ✅ Changelog page from Markdown entries (`src/content/changelog`)
- ✅ Domain and hosting: `invoicing.dawnstudio.co` on Cloudflare Pages (free plan), project `dawnstudio-invoicing`

### E13 · Integrations 🟡

Send invoices and take card payments without leaving the app. Providers live in `packages/integrations` behind one interface (`IntegrationProvider`: `test`, `deliver`, `destinations`, `createPaymentLink`, `syncPaymentStatus`, `deactivatePaymentLink`); capabilities, not provider names, drive the UI. Paste-a-key auth, no backend.

- ✅ Integration framework: provider interface and registry, connections per workspace (`integration_connections`, migration 0005) holding only non-secret settings; keys and tokens in the OS keychain (`integration-secrets.bin`, safeStorage), never in workspace files or backups, so a restored workspace asks for them again. Settings → Integrations builds each connect form from the provider's fields, checks the key before saving, and shows status (connected, error with the reason, key missing). All provider calls run in main; a bad key or missing permission marks the connection with the reason
- ✅ Email delivery: SMTP (nodemailer; STARTTLS/TLS, app-password hints) and Resend (API key; checks the sending domain is verified, accepts sending-only keys). Plain text with the PDF attached, From name defaults to the business
- ✅ "Sign in with …" instead of pasted keys (OAuth with PKCE and a loopback redirect, public clients, no backend): Slack (a user token, so invoices are posted as the person who signed in; desktop sign-ins can't get bot scopes) and Resend (`emails:send` only, the client id is a metadata document on the website), plus two new email providers that only sign in, Gmail (Gmail API, `gmail.send`) and Outlook (Microsoft Graph, `Mail.Send`). Refresh tokens are kept beside the access token in the keychain, and the access token is refreshed before use, one refresh at a time because they rotate. An ended sign-in shows "Reconnect"; disconnecting revokes the grant. A pasted key still works for Slack and Resend. Client ids go in `packages/integrations/src/oauth-clients.ts`, with registration steps in `docs/integrations-oauth.md`
- ⬜ Register the Slack app, the Google project (and get `gmail.send` verified), the Microsoft app, and publish the Resend client document; until then those sign-ins aren't offered
- ✅ Send dialog "Send with": a connected email service, Slack, or the user's own email app as before; remembers the last method and Slack destination per workspace. Sends land in the activity as "Sent to … via Resend"
- ✅ Stripe payment links: restricted key (Products, Prices, Payment Links: Write; Checkout Sessions: Read); a one-payment link for the open balance (`payment_links`); "Payment link" panel on open invoices (create, copy, open, check, switch off) and an "Add a payment link" switch in the Send dialog. `{invoice.paymentLink}` in email and Slack templates; lines using it are left out when there's no link. Copy summary includes it
- ✅ Payment status sync (pulled; no webhooks without a backend): 10 s after launch, every 15 minutes, when the invoice is opened, and right after a payment or void. Paid Checkout Sessions become payments (method "Stripe", recorded once by reference, capped at the balance) and mark the invoice paid; a toast says so. Links are switched off when the invoice is paid another way, voided, or its balance changes
- ✅ Slack delivery: bot token of the user's own Slack app (scopes in the connect dialog); channels the app is in and people (DM via `conversations.open`); PDF uploaded with the external upload flow and shared with the message. Slack message templates in Settings → Messages
- ✅ Tests: providers against a stubbed `fetch`, repositories, and the main-process runtime (connect, link reuse, paid/void/stale-balance sync, broken key, missing key)
- ⬜ Verify against the live services (built from the API docs; tested end to end only against stand-ins)
- 🔮 Stripe sign-in (its OAuth exchange needs our platform's secret key) and real-time payment status: need a small token-exchange/webhook backend
- 🔮 "Pay online" link printed on the PDF (issued invoices render from their frozen snapshot)

### E14 · More document types 🔮

- 🔮 Quotes / estimates → convert to invoice
- 🔮 Recurring invoices (schedule, auto-draft)
- ✅ Multiple businesses → workspaces (E1)
- 🔮 Jurisdiction-specific tax (VAT, reverse charge)
- 🔮 Cloud sync

### E15 · AI assistant 🟡

Describe the work, drop in a timesheet or a screenshot of an old invoice, mention a client — get a draft invoice you review and issue. Vercel AI SDK v7, UI from AI Elements (shadcn registry, vendored in `packages/ui/src/components/ai-elements`). Off until the user connects a provider; nothing leaves the computer before that. The app is open source, which is what lets it use ChatGPT plans without OpenAI's approval.

**Providers**

- ✅ OpenRouter, the default: "Connect" runs OpenRouter's OAuth PKCE flow (loopback redirect on localhost, no client secret) and gets a key tied to the user's own account and credits; pasting a key also works (checked against `/key`). Spend shown in Settings. Default model `anthropic/claude-sonnet-5.5`; model picker lists tool-capable models with image/PDF support and price
- ✅ ChatGPT plan ("Sign in with ChatGPT", open-source track): OIDC + PKCE on `127.0.0.1:1455/auth/callback`, dynamic client registration (issued client id and a per-install `ext_agent_host_id` kept), scope `chatgpt.tokens.use.direct` checked, refresh one at a time, revocation on sign-out. Requests go to the Responses API with `store: false`, streaming, developer-role instructions, no sampling settings. Plan error codes shown in plain words; "Using your ChatGPT plan · Manage usage" under the box and a one-time notice
- ⬜ Verify both sign-ins against the live services (built from the docs; tested end to end only against a local OpenRouter stand-in)
- ❌ Claude plan (Pro/Max): Anthropic's terms forbid it; Claude stays available through OpenRouter
- 🔮 Own API keys (OpenAI, Anthropic) and a Dawn-hosted plan: later, with the backend and plans

**Architecture**

- ✅ Replies run in the main process (`src/main/assistant`): keys and tokens never reach the page; `streamText` + `toUIMessageStream` chunks go over IPC to a custom `ChatTransport` for `useChat`
- ✅ Credentials per computer in the OS keychain (`safeStorage` async API), outside workspace files and backups; provider and model choice in `preferences.json`
- ✅ Conversations saved per workspace (`assistant_chats`, migration 0004), before and after each reply; history menu, delete one or all
- ✅ Attachments stored once by content hash (`userData/attachments`); messages point at `attachment:<id>`. Images and PDFs go to the model as files, CSV/TXT/Markdown/JSON as text; types checked by their bytes, 20 MB each
- ✅ Tests: tools on a real database, error wording (`apps/desktop`, vitest); dev-only `INVOICING_OPENROUTER_API` lets end-to-end runs use a stand-in

**Prompt input**

- ✅ AI Elements prompt input: Enter to send, Shift+Enter for a new line, stop while streaming, retry on error, model picker
- ✅ Attach by button, drop or paste; chips with preview; unsupported files refused with a reason
- ✅ `@` (or the @ button) mentions clients, invoices and saved items; their current data goes with the message
- ✅ The open invoice or client is passed along, so "this invoice" works
- ⬜ Slash commands (suggestions on the empty screen cover the common jobs for now)

**Tools**

- ✅ Read: business profile, clients, invoices, saved items, tax rates, period report
- ✅ Write, each an approval card showing exactly what will be written (client details, draft lines and total): create client, create draft invoice, update draft, save item; "Open" afterwards
- ✅ Approval mode: "Ask before changes" (default) or "Make changes for me", in the prompt box and Settings → Assistant (per computer); the model is told which, and still only creates drafts
- ✅ Steps shown as a trace (shadcn trace / AI Elements stack-trace style): one quiet line per lookup or change ("Searched clients for “Nordlys” · 1 found"), shimmering while running, opening to the details
- ✅ Model picker for non-experts: maker logos (bundled monochrome SVGs from models.dev), plain names, three recommended picks with what they're good for, $–$$$$ instead of prices
- ✅ Never: issuing, sending, payments, voiding and deleting stay with the user

**Where it lives**

- ✅ A prompt pill floating at the bottom of every screen: one round line with rotating hints ("Who owes me money?") and an accent light orbiting its edge. Typing grows it wider and taller, squares its corners to the prompt box's and brings in the toolbar (attach, @, model, approval mode). Sending opens the panel on the right on a new conversation with that message, and the pill steps aside (off towards the panel) until the panel closes. Hidden when the assistant is off in the workspace. Reduced motion respected
- ✅ A panel on the right: ⌘J, the pill's panel button, the sidebar button, View → Assistant, and "Ask the assistant" in ⌘K (with the typed text). Before the first message: the workspace's mark, "What are we invoicing today?", chips for what needs attention (outstanding, overdue, drafts) and three suggestions
- ✅ Start screen setting (Settings → Appearance, per computer): Dashboard (default), Invoices, Clients or Reports opens on launch. The full-screen Home was removed
- ✅ Settings → Assistant: providers, model, per-workspace switch, delete conversations
- ⬜ Landing page: mention the assistant and keep "local-first" honest (the provider is the one place data goes, by choice)

## Suggested order

E3 → E4 → E5 → E6 → E7 → E8 → E9 → E10 (polish alongside) → E11 → E12 → E15 (AI: connections and architecture → prompt input → read tools → write tools with approval → file extraction → panel and entry points). E13 (integrations: framework → email → Stripe → Slack). E14 later.
