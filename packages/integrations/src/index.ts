import { IntegrationError } from "./errors";
import { gmailProvider } from "./gmail";
import { outlookProvider } from "./outlook";
import { resendProvider } from "./resend";
import { slackProvider } from "./slack";
import { smtpProvider } from "./smtp";
import { stripeProvider } from "./stripe";
import type { IntegrationProvider, ProviderInfo } from "./types";

export { IntegrationError } from "./errors";
export { gmailProvider } from "./gmail";
export {
	authorizeUrl,
	exchangeCode,
	idTokenClaims,
	readStandardTokens,
	refreshTokens,
} from "./oauth";
export { OAUTH_CLIENTS } from "./oauth-clients";
export { outlookProvider } from "./outlook";
export { resendProvider } from "./resend";
export { SLACK_SCOPES, slackProvider } from "./slack";
export { smtpProvider } from "./smtp";
export { stripeProvider } from "./stripe";
export type * from "./types";

/** Every provider the app knows, in the order Settings lists them. */
export const PROVIDERS: IntegrationProvider[] = [
	gmailProvider,
	outlookProvider,
	smtpProvider,
	resendProvider,
	stripeProvider,
	slackProvider,
] as IntegrationProvider[];

/** What the app shows about each provider, with whether sign-in works in this build. */
export const providerInfos = (): ProviderInfo[] =>
	PROVIDERS.map(({ info, oauth }) => ({
		...info,
		signIn: oauth
			? { label: oauth.label, available: oauth.client !== null, note: oauth.note }
			: null,
	}));

export function getProvider(id: string): IntegrationProvider {
	const provider = PROVIDERS.find((candidate) => candidate.info.id === id);
	if (!provider) throw new IntegrationError("config", `Unknown integration ${id}`);
	return provider;
}
