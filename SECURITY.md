# Security policy

Invoicing keeps business data, bank details and sign-ins to email and payment services on the
user's computer. We take reports about anything that could expose them seriously.

## Supported versions

Fixes go into the latest release. Installed apps pick it up through the built-in updater.

| Version        | Supported |
| -------------- | --------- |
| Latest release | ✅        |
| Older releases | ❌        |

## Reporting a vulnerability

**Please don't open a public issue.** Report it privately instead:

1. Go to the [Security tab](https://github.com/Dawn-Studio/invoicing/security) of this repository.
2. Click **Report a vulnerability** and describe the problem: what an attacker can do, the
   version and OS you tested on, and the steps or a proof of concept.

You'll get a reply within 3 working days. We'll keep you updated while we work on a fix, agree
on a disclosure date with you, and credit you in the release notes and the advisory unless you'd
rather stay anonymous.

## What's in scope

These are the parts where a bug matters most:

- **The Electron security boundary:** the sandboxed renderer, the preload bridge and IPC
  validation (anything that lets page content reach Node, the file system or other IPC calls).
- **Stored secrets:** integration tokens, API keys and AI provider sign-ins, which are encrypted
  with the OS keychain through Electron `safeStorage`.
- **OAuth sign-in:** the loopback redirect, PKCE and state handling, token refresh and revocation.
- **The local MCP server:** it listens on `127.0.0.1` behind a bearer token. Anything that lets
  another program or a web page use it without the token is in scope.
- **Backups and invoice rendering:** crafted backups, logos or invoice content that
  lead to code execution, file access or data from another workspace.
- **Updates and releases:** anything that lets someone else's build be installed as an update.

## Out of scope

- An attacker who already controls the user's account or computer (they can read the database
  and the keychain anyway).
- The macOS Gatekeeper and Windows SmartScreen warnings on unsigned builds. These are known and
  documented.
- Vulnerabilities in third-party services (Slack, Google, Microsoft, Stripe, Resend, OpenAI,
  OpenRouter). Report those to the service.
- Reports from automated scanners without a demonstrated impact.
