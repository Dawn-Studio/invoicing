import type { Db } from "../database";
import { assistantChatRepository } from "./assistant-chats";
import { catalogRepository } from "./catalog";
import { clientRepository } from "./clients";
import { createContext, type RepositoryContext } from "./context";
import { integrationRepository, paymentLinkRepository } from "./integrations";
import { invoiceRepository } from "./invoices";
import { paymentAccountRepository } from "./payment-accounts";
import { profileRepository } from "./profile";
import { reportRepository } from "./reports";
import { settingsRepository } from "./settings";
import { taxRateRepository } from "./tax-rates";

export function createRepositories(db: Db, overrides?: Partial<Omit<RepositoryContext, "db">>) {
	const ctx = createContext(db, overrides);
	return {
		profile: profileRepository(ctx),
		clients: clientRepository(ctx),
		paymentAccounts: paymentAccountRepository(ctx),
		taxRates: taxRateRepository(ctx),
		catalog: catalogRepository(ctx),
		invoices: invoiceRepository(ctx),
		settings: settingsRepository(ctx),
		reports: reportRepository(ctx),
		assistantChats: assistantChatRepository(ctx),
		integrations: integrationRepository(ctx),
		paymentLinks: paymentLinkRepository(ctx),
	};
}

export type Repositories = ReturnType<typeof createRepositories>;
export type { AssistantChat, AssistantChatSummary } from "./assistant-chats";
export type { CatalogListOptions } from "./catalog";
export type { ClientListOptions } from "./clients";
export type { ConnectionInput, PaymentLinkInput } from "./integrations";
export type { InvoiceListOptions } from "./invoices";
export type { ExportInvoice, ExportPayment, ReportConversion } from "./reports";
export { lastMonths } from "./reports";
