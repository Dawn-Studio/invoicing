# Integrations: "Sign in with …" setup

Slack, Resend, Gmail and Outlook connect through browser sign-in: OAuth 2 authorization code with PKCE and a loopback redirect (`127.0.0.1` or `localhost`). They're public clients, so the app holds no real secret. That's why the client ids can sit in the open-source repo and no backend is needed.

The client ids live in `packages/integrations/src/oauth-clients.ts`. A service with an empty id offers no sign-in in that build. Slack and Resend then fall back to a pasted key, and Gmail and Outlook show "Not available yet". During development, set the environment variables instead of editing the file:

| Service   | Variable(s)                                                    |
| --------- | -------------------------------------------------------------- |
| Slack     | `INVOICING_SLACK_CLIENT_ID`                                    |
| Resend    | `INVOICING_RESEND_CLIENT_ID`                                   |
| Google    | `INVOICING_GOOGLE_CLIENT_ID`, `INVOICING_GOOGLE_CLIENT_SECRET` |
| Microsoft | `INVOICING_MICROSOFT_CLIENT_ID`                                |

Tokens are stored like keys, in the OS keychain (`integration-secrets.bin`). The refresh token sits beside the access token, and the access token is refreshed shortly before use. Refresh tokens rotate, so only one refresh per connection runs at a time. When a refresh is refused, the connection shows "Reconnect", which signs the same connection in again. Disconnecting revokes the grant where the service supports it (Slack, Resend, Google).

## Slack

1. api.slack.com/apps → Create New App → From scratch. Name it "Invoicing".
2. OAuth & Permissions → Redirect URLs: add `http://localhost:53682/slack/callback`. Slack matches it exactly, so the app always uses port 53682 (sign-in says so if another app holds it).
3. User Token Scopes: `chat:write`, `files:write`, `channels:read`, `groups:read`, `im:write`, `users:read`. Desktop sign-ins can't get bot scopes, so invoices are posted as the person who signed in.
4. Turn on PKCE in the app settings. This is permanent: the app becomes a public client. Turn on token rotation as well (also permanent).
5. Manage Distribution → activate public distribution, so other workspaces can install it. Workspaces that require app approval will ask an admin.
6. Put the Client ID in `OAUTH_CLIENTS.slack`.

PKCE refresh tokens expire after 30 days without use, so a Slack connection left unused for a month asks to reconnect.

## Resend

Resend accepts the URL of a client metadata document as the client id. The document is `apps/web/public/oauth/resend.json`; the landing site serves it.

1. Check `client_id` in that file is the exact URL it will be served from (`https://invoicing.dawn.studio/oauth/resend.json` while the domain is the placeholder in `apps/web/src/site.ts`).
2. Deploy the site, and check the URL returns the JSON with a 200 and no redirect.
3. Put the same URL in `OAUTH_CLIENTS.resend`.

The redirect is `http://127.0.0.1/oauth/callback` on any port. Only `emails:send` is requested. Those tokens can't list domains, so the sending domain is checked on the first send rather than when connecting. Access tokens last 15 minutes and refresh; refresh tokens last 60 days from their last use.

## Gmail (Google)

1. console.cloud.google.com → new project → enable the Gmail API.
2. OAuth consent screen: External. Add app name, support email, home page, privacy policy and authorized domain. Scopes: `openid`, `email`, `https://www.googleapis.com/auth/gmail.send`.
3. Credentials → Create OAuth client ID → Desktop app. Loopback redirects on any port are allowed without listing them.
4. Put the client ID and its "client secret" in `OAUTH_CLIENTS.google`. For desktop clients Google doesn't treat that secret as confidential, but the token endpoint still asks for it.
5. Publish the app and submit it for verification. `gmail.send` is a sensitive scope: Google reviews it (privacy policy, demo video), but it needs no security assessment. Until it's verified, users see an "unverified app" warning and the app is limited to 100 users.

## Outlook (Microsoft)

1. entra.microsoft.com → App registrations → New registration. Pick "Accounts in any organizational directory and personal Microsoft accounts".
2. Authentication → Add a platform → Mobile and desktop applications → custom redirect URI `http://localhost/oauth/callback`. Microsoft ignores the port for loopback redirects.
3. Authentication → Advanced settings → Allow public client flows: Yes.
4. API permissions → Microsoft Graph, delegated: `Mail.Send`, `User.Read`, `offline_access`, `openid`, `email`.
5. Put the Application (client) ID in `OAUTH_CLIENTS.microsoft`.
6. Optional but recommended: publisher verification, so users don't see "unverified". Some organisations require an admin to approve the app.

## Stripe

Stripe stays on a restricted API key. Its OAuth token exchange needs the platform's secret key, so a server would have to do it. See the E13 entry in `docs/epics.md`.
