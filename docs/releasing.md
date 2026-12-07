# Releasing

Releases are built by GitHub Actions (`.github/workflows/release.yml`) and published as GitHub
Releases. Installed apps check the latest published release for updates.

The workflow runs on every push to `main`, but it only builds when the version in
`apps/desktop/package.json` has no published release yet. Pushing without a version bump does
nothing (the run stops after one step), so merge as often as you like.

## Cut a release

1. Bump the version in `apps/desktop/package.json` (it must go up, or installed apps won't
   update):

   ```sh
   pnpm --filter @dawnstudio/desktop exec npm version 0.2.0 --no-git-tag-version
   ```

2. Commit and push (or merge a PR) to `main`:

   ```sh
   git commit -am "Release 0.2.0"
   git push
   ```

3. The workflow checks the code, creates a draft release with generated notes, uploads the
   builds from three runners and, once all three are green, publishes it and tags the commit
   `v0.2.0`. Installed apps notice within a few hours (or right away via
   _Check for Updates…_). Edit the notes on GitHub afterwards if you like.

If a build fails, the draft stays behind with whatever was uploaded and nothing is published.
Fix it and push again with the same version (the draft is reused), or rerun the workflow from
the Actions tab (_Run workflow_).

## What gets built

| Platform                  | Files                                    | Updates                                          |
| ------------------------- | ---------------------------------------- | ------------------------------------------------ |
| macOS, Apple silicon      | `Invoicing-<v>-mac-arm64.dmg` (+ `.zip`) | "Update available" → download page               |
| macOS, Intel              | `Invoicing-<v>-mac-x64.dmg` (+ `.zip`)   | "Update available" → download page               |
| Windows x64               | `Invoicing-<v>-windows-setup.exe`        | Downloads in the background, installs on restart |
| Linux x64                 | `Invoicing-<v>-linux-x86_64.AppImage`    | Downloads in the background, installs on restart |
| Linux x64 (Debian/Ubuntu) | `invoicing_<v>_amd64.deb`                | "Update available" → download page               |

The `latest*.yml` and `.blockmap` files in the release are what the app reads to find and
download updates; leave them in place.

## Unsigned builds

There's no Apple Developer ID or Windows code-signing certificate yet, so:

- **macOS**: the app is ad-hoc signed and not notarized. The first launch is blocked; right-click
  the app → **Open** → **Open** (or System Settings → Privacy & Security → **Open Anyway**).
  macOS won't let an unsigned app replace itself, so updates are a new download dragged into
  Applications. Data lives in `~/Library/Application Support/Invoicing` and is kept.
- **Windows**: SmartScreen warns about an unknown publisher: **More info** → **Run anyway**.
- **Linux**: make the AppImage executable (`chmod +x`), or install the `.deb` with
  `sudo apt install ./invoicing_<v>_amd64.deb`.

Signing and notarization (and with them, automatic updates on macOS) are planned; see E11 in
`docs/epics.md`.

## Turning on macOS signing

The release workflow signs and notarizes the Mac builds as soon as these repository secrets
exist (Settings → Secrets and variables → Actions). Until then it builds ad-hoc signed, as above.

| Secret                       | What it is                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `MAC_CERTIFICATE_P12_BASE64` | The **Developer ID Application** certificate and its private key, exported from Keychain as `.p12`, then `base64 -i cert.p12 \| pbcopy` |
| `MAC_CERTIFICATE_PASSWORD`   | The password chosen when exporting the `.p12`                                                                                           |
| `APPLE_API_KEY_P8`           | App Store Connect → Users and Access → Integrations → Team Keys: a key with the _Developer_ role, the `.p8` file's contents             |
| `APPLE_API_KEY_ID`           | That key's ID                                                                                                                           |
| `APPLE_API_ISSUER`           | The Issuer ID shown above the keys                                                                                                      |

With the certificate set, the workflow builds with hardened runtime and electron-builder's
default Electron entitlements, then notarizes with the API key. Once a signed release is out,
macOS can install updates itself: allow it in `canInstall` in
`apps/desktop/src/main/updates.ts` and drop the "unsigned" notes above and in the README.

Windows signing isn't wired up yet. The cheapest route is Azure Trusted Signing; electron-builder supports it through `win.azureSignOptions`.

## Building locally

```sh
pnpm build
pnpm package:mac      # or package:win / package:linux
```

Output goes to `apps/desktop/release/`. Local builds carry no update settings, so they never
check for updates. The `.deb` needs a homepage; pass
`-c.extraMetadata.homepage=<url>` when building it locally.

## Trying updates in development

Create `apps/desktop/dev-app-update.yml` (git-ignored) naming a repository with published
releases:

```yaml
provider: github
owner: <owner>
repo: <repo>
```

`pnpm dev:desktop` then checks that repository like an installed app would (against the
version in `apps/desktop/package.json`). Delete the file to turn it off.

## Changelog on the website

Add `apps/web/src/content/changelog/<version>.md` for each release (copy the latest one).
Leave `date` out while it's being prepared (shown as "Coming soon"), and set it when you
publish.
