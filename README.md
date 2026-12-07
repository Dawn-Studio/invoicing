<p align="center">
  <img src="apps/desktop/build/icon.png" width="112" height="112" alt="Invoicing app icon">
</p>

<h1 align="center">Invoicing</h1>

<p align="center">
  <b>Invoices that look like your brand, kept on your own computer.</b><br>
  A local-first desktop app for freelancers and small studios. No account, no subscription, no cloud.
</p>

<p align="center">
  <a href="https://invoicing.dawnstudio.co/download"><b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="https://invoicing.dawnstudio.co">Website</a>
  &nbsp;·&nbsp;
  <a href="https://invoicing.dawnstudio.co/changelog">Changelog</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Dawn-Studio/invoicing/discussions">Discussions</a>
</p>

<p align="center">
  <a href="https://github.com/Dawn-Studio/invoicing/actions/workflows/ci.yml"><img src="https://github.com/Dawn-Studio/invoicing/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Dawn-Studio/invoicing?color=7c3aed" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-555" alt="macOS, Windows and Linux">
  <a href="https://github.com/Dawn-Studio/invoicing/stargazers"><img src="https://img.shields.io/github/stars/Dawn-Studio/invoicing?style=flat&color=7c3aed" alt="GitHub stars"></a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/editor-dark.png">
  <img src="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/editor-light.png" alt="The invoice editor: the form on the left, the printed page on the right, updating as you type.">
</picture>

## Why Invoicing

- **Your books stay yours.** Everything lives in a SQLite file on your computer. There's no
  account to make and no server of ours to go down. It works on a plane.
- **Invoices that look like you.** Your logo, accent colour and font, in a live preview that's
  exactly the PDF you send.
- **Built for real billing.** Numbering patterns, immutable issued invoices, partial payments,
  multiple currencies that are never mixed, and tax summaries ready for your return.
- **Fast.** ⌘K for everything, keyboard shortcuts on every screen, native menus.
- **Open source.** MIT licensed. Read the code that handles your money.

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Invoices</h3>
      <ul>
        <li>Drafts save as you type, with the printed page updating beside the form</li>
        <li>Your own numbering pattern, e.g. <code>INV-{YYYY}-{SEQ:4}</code>, assigned when you issue</li>
        <li>Issued invoices are locked and kept exactly as sent</li>
        <li>Full and partial payments, and overdue invoices that stand out</li>
        <li>Printed in English, German, French, Spanish, Dutch, Polish or Ukrainian</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Clients and reports</h3>
      <ul>
        <li>Clients fill in their currency, terms and payment account on every invoice</li>
        <li>Saved items, tax rates per line, discounts</li>
        <li>Dashboard of what's owed, what's late and what came in, per currency</li>
        <li>Revenue by client and a tax summary by rate for any period</li>
        <li>CSV exports and every PDF in one zip, for your accountant</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Send and get paid</h3>
      <ul>
        <li>Send invoices through Gmail, Outlook, Resend or your own SMTP server</li>
        <li>Post them to a Slack channel or DM</li>
        <li>Stripe payment links on the invoice</li>
        <li>Or export the PDF and open a ready-written email in your mail app</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Your data</h3>
      <ul>
        <li>Separate workspaces for separate businesses</li>
        <li>Daily backups kept for two weeks, plus a copy before every update</li>
        <li>Backup files you can save anywhere and restore in a click</li>
        <li>Sign-ins and API keys encrypted in your system keychain</li>
      </ul>
    </td>
  </tr>
</table>

### AI, if you want it

The built-in assistant turns timesheets, PDFs and screenshots into invoice lines, and knows your
clients, invoices and saved items. Sign in with your ChatGPT account or OpenRouter. It asks before
it creates or issues anything.

Prefer your own tools? Turn on the local **MCP server** and use Invoicing from Claude Desktop,
Claude Code or any other MCP app. It runs only on your computer, behind a token, and sending,
payments and deleting stay in the app.

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/dashboard-dark.png">
        <img src="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/dashboard-light.png" alt="Dashboard: what's owed, what's late and what came in, per currency.">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/invoices-dark.png">
        <img src="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/invoices-light.png" alt="Invoice list: every invoice and where it stands.">
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/reports-dark.png">
        <img src="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/reports-light.png" alt="Reports: revenue by client, a tax summary, and exports for your accountant.">
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/palette-dark.png">
        <img src="https://github.com/Dawn-Studio/invoicing/raw/main/apps/web/src/assets/screenshots/palette-light.png" alt="Command palette: jump to any client or invoice, or run any command.">
      </picture>
    </td>
  </tr>
</table>

## Download

Get the latest version from the [website](https://invoicing.dawnstudio.co/download) or
[GitHub Releases](https://github.com/Dawn-Studio/invoicing/releases/latest).

| Platform             | File                                         |
| -------------------- | -------------------------------------------- |
| macOS, Apple silicon | `Invoicing-<version>-mac-arm64.dmg`          |
| macOS, Intel         | `Invoicing-<version>-mac-x64.dmg`            |
| Windows 10 and 11    | `Invoicing-<version>-windows-setup.exe`      |
| Linux                | `.AppImage`, or `.deb` for Debian and Ubuntu |

> [!NOTE]
> Builds aren't code-signed yet. On macOS, right-click the app → **Open** the first time (or
> System Settings → Privacy & Security → **Open Anyway**). On Windows, click **More info** →
> **Run anyway**. Updates install themselves on Windows and with the AppImage; elsewhere the app tells
> you when a new version is out.

## What leaves your computer

Nothing, unless you use a feature that needs it. There's no telemetry, no analytics and no
account. Here's every connection the app can make:

| When                                       | Where                                                                   | What's sent                                   |
| ------------------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------- |
| Checking for updates                       | GitHub Releases                                                         | Nothing beyond the request itself             |
| Reports, if you bill in several currencies | [Frankfurter](https://frankfurter.dev) (ECB rates)                      | Dates and currency codes only                 |
| You send an invoice or make a payment link | The service you connected (Gmail, Outlook, Resend, SMTP, Slack, Stripe) | That invoice, to that service                 |
| You use the AI assistant                   | ChatGPT or OpenRouter, whichever you signed in with                     | Your messages and what the assistant looks up |
| The AI model picker                        | models.dev                                                              | Requests for provider logos                   |

## Build from source

You need Node 26 (`nvm use`) and pnpm 10 (`corepack enable`).

```bash
git clone https://github.com/Dawn-Studio/invoicing.git
cd invoicing
pnpm install
pnpm dev:desktop
```

`pnpm package:mac` (or `:win`, `:linux`) builds installers into `apps/desktop/release`.
[CONTRIBUTING.md](CONTRIBUTING.md) covers the rest: the layout, tests, migrations and how to work
on integrations.

**Under the hood:** Electron, React, Tailwind and shadcn/ui, SQLite through Drizzle, zod at every
boundary, an Astro landing page sharing the same components, in a pnpm and Turborepo monorepo.
[PLAN.md](PLAN.md) explains the architecture, and [docs/epics.md](docs/epics.md) is the roadmap.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get
started, and look for [`good first issue`](https://github.com/Dawn-Studio/invoicing/labels/good%20first%20issue)
if you want something to pick up. Everyone taking part follows the
[Code of Conduct](CODE_OF_CONDUCT.md).

Found a security problem? Please report it privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Dawn Studio
