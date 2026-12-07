# Contributing to Invoicing

Thanks for helping out! Bug reports, fixes, translations, docs and new integrations are all
welcome. This guide covers how to get the app running and how changes get merged.

By taking part you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- **Found a bug?** Search the [issues](https://github.com/Dawn-Studio/invoicing/issues) first,
  then open one with the bug report form.
- **Have an idea or a question?** Start a
  [discussion](https://github.com/Dawn-Studio/invoicing/discussions). Ideas that get support
  become issues.
- **Want to write code?** Small fixes can go straight to a pull request. For anything bigger (a
  new screen, an integration, a schema change), comment on the issue or open one first, so we
  can agree on the approach before you spend time on it.
- **Looking for something to pick up?** Try
  [`good first issue`](https://github.com/Dawn-Studio/invoicing/labels/good%20first%20issue) or
  [`help wanted`](https://github.com/Dawn-Studio/invoicing/labels/help%20wanted).
- **Security problem?** Don't open an issue; follow [SECURITY.md](SECURITY.md).

## Setting up

You need:

- **Node 26** (pinned in `.nvmrc`; the minimum is 22.23): `nvm install && nvm use`
- **pnpm 10**: `corepack enable` picks up the version from `package.json`

```bash
git clone https://github.com/Dawn-Studio/invoicing.git
cd invoicing
pnpm install
pnpm dev:desktop   # the Electron app, with hot reload
pnpm dev:web       # the landing page at http://localhost:4321
```

Development builds keep their data apart from the installed app (on macOS in
`~/Library/Application Support/Invoicing (Dev)`), so you can experiment freely.

### Commands

| Command                     | What it does                                                           |
| --------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev:desktop`          | Run the Electron app with hot reload                                   |
| `pnpm dev:web`              | Run the landing page                                                   |
| `pnpm lint` / `pnpm format` | Biome check / apply fixes and formatting                               |
| `pnpm test`                 | Unit tests (`core` domain logic, `db` repositories against SQLite)     |
| `pnpm typecheck`            | TypeScript across all packages (`astro check` for the site)            |
| `pnpm build`                | Build the app and the site                                             |
| `pnpm package:mac`          | Build `.dmg` files into `apps/desktop/release` (also `:win`, `:linux`) |

## How the code is organised

| Path                         | What's in it                                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `apps/desktop`               | The Electron app: `src/main` (data, IPC, PDF, integrations), `src/preload`, `src/renderer` (React), `src/shared` (IPC contract) |
| `apps/web`                   | The Astro landing page, using the same components as React islands                                                              |
| `packages/core`              | Pure domain logic: money, totals, tax, numbering, snapshots, zod input schemas                                                  |
| `packages/db`                | SQLite schema (Drizzle), migrations and repositories; main process only                                                         |
| `packages/ui`                | shadcn/ui components, theme tokens, Motion presets                                                                              |
| `packages/invoice-templates` | Invoice layouts, used for both the live preview and the PDF                                                                     |
| `packages/integrations`      | Slack, email, Stripe and other providers                                                                                        |
| `packages/config`            | Shared tsconfig presets                                                                                                         |

[PLAN.md](PLAN.md) explains the architecture. A few rules matter for almost every change:

- **The main process owns data and secrets.** The renderer is sandboxed and only talks to main
  through the typed preload API. Validate every IPC payload with zod in main.
- **Money is integers.** Amounts are minor units plus an ISO 4217 code; quantities are integer
  thousandths. Rounding lives in `packages/core` and is unit-tested. Never use floats for money.
- **Issued invoices are immutable.** They render only from their snapshot. Change things through
  voiding, not by editing.
- **Secrets never go into SQLite.** Tokens and keys are encrypted with the OS keychain.

### Changing the database schema

Edit `packages/db/src/schema.ts`, then generate a migration and commit it with your change:

```bash
pnpm --filter @dawnstudio/db db:generate --name describe_the_change
```

Migrations run when the app starts. Never edit a migration that has been released; add a new one.

### Adding shadcn components

Use the wrapper, not the shadcn CLI directly:

```bash
pnpm --filter @dawnstudio/ui shadcn:add dialog
```

shadcn 4.x rewrites the `cn` import to a third-party npm package named `cn`; the wrapper fixes the
imports, removes that package and formats the result. Pass `-o` to let it overwrite existing
components that the new one depends on.

### Working on integrations

Sign-in with Slack, Google, Microsoft and Resend needs OAuth client ids. Builds from a fork
have none, so those services fall back to a pasted key or show "Not available yet". To test
sign-in, register your own OAuth app and set the `INVOICING_*` environment variables described in
`docs/integrations-oauth.md`.

## Style

- **Biome** formats and lints everything (tabs, double quotes). Run `pnpm format` before you
  commit; CI fails on lint errors.
- **TypeScript is strict.** No `any` without a comment explaining why.
- **UI:** use the tokens and components from `packages/ui`, Lucide icons, and keep controls flat
  (no gradients or shadows on buttons). Check both light and dark mode.
- **Copy:** short, plain sentences. Say what happens ("Sends the invoice to Slack"), not what
  the feature is called.

## Tests

Add or update tests with your change:

- Domain logic in `packages/core` needs unit tests, especially anything touching money, tax,
  rounding or numbering.
- Repository changes in `packages/db` are tested against a real SQLite database.
- Integrations are tested against a mocked `fetch`; see `packages/integrations/src/*.test.ts`.

CI runs the tests on Linux, macOS and Windows.

## Pull requests

1. Fork the repo and branch from `main`.
2. Keep the PR focused on one change. Separate refactors from behaviour changes.
3. Make sure `pnpm lint`, `pnpm typecheck` and `pnpm test` pass.
4. Fill in the PR template. For UI changes, add before/after screenshots (light and dark).
5. Write commit messages in the imperative, describing the change:
   `Add CSV export for payments`, not `added stuff`.

A maintainer reviews every PR. We may suggest changes or push small fixes to your branch. Once
it's approved and green, we squash-merge it.

## License

Invoicing is [MIT licensed](LICENSE). By contributing, you agree that your contributions are
licensed under the same terms.
