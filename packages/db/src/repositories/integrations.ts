import type {
	ConnectionStatus,
	IntegrationConnection,
	PaymentLink,
	PaymentLinkStatus,
} from "@dawnstudio/core";
import { and, asc, desc, eq } from "drizzle-orm";
import { integrationConnections, paymentLinks } from "../schema";
import { notFound, type RepositoryContext } from "./context";

export interface ConnectionInput {
	provider: string;
	label: string;
	config: Record<string, unknown>;
	secretRef: string;
	status: ConnectionStatus;
	statusMessage?: string;
	lastCheckedAt?: number | null;
}

export interface PaymentLinkInput {
	invoiceId: string;
	connectionId: string;
	provider: string;
	externalId: string;
	url: string;
	amount: number;
	currency: string;
}

/**
 * The workspace's integration connections. The rows hold what the provider needs that isn't
 * secret; the app keeps the secrets apart (see `secretRef`).
 */
export function integrationRepository({ db, now, newId }: RepositoryContext) {
	const find = (id: string): IntegrationConnection | null =>
		db.select().from(integrationConnections).where(eq(integrationConnections.id, id)).get() ?? null;

	return {
		list(): IntegrationConnection[] {
			return db
				.select()
				.from(integrationConnections)
				.orderBy(asc(integrationConnections.createdAt))
				.all();
		},

		find,

		get(id: string): IntegrationConnection {
			return find(id) ?? notFound("Connection");
		},

		create(input: ConnectionInput): IntegrationConnection {
			const id = newId();
			const timestamp = now();
			db.insert(integrationConnections)
				.values({
					statusMessage: "",
					lastCheckedAt: null,
					...input,
					id,
					createdAt: timestamp,
					updatedAt: timestamp,
				})
				.run();
			return this.get(id);
		},

		update(
			id: string,
			patch: Partial<Pick<IntegrationConnection, "label" | "config" | "secretRef">>,
		): IntegrationConnection {
			this.get(id);
			db.update(integrationConnections)
				.set({ ...patch, updatedAt: now() })
				.where(eq(integrationConnections.id, id))
				.run();
			return this.get(id);
		},

		/** The outcome of a check or of using the connection. */
		setStatus(id: string, status: ConnectionStatus, message = ""): IntegrationConnection {
			this.get(id);
			const timestamp = now();
			db.update(integrationConnections)
				.set({ status, statusMessage: message, lastCheckedAt: timestamp, updatedAt: timestamp })
				.where(eq(integrationConnections.id, id))
				.run();
			return this.get(id);
		},

		/** Payment links made through it stay on their invoices, without a connection. */
		delete(id: string): void {
			db.delete(integrationConnections).where(eq(integrationConnections.id, id)).run();
		},
	};
}

/** Online payment links, newest first per invoice. */
export function paymentLinkRepository({ db, now, newId }: RepositoryContext) {
	const get = (id: string): PaymentLink =>
		db.select().from(paymentLinks).where(eq(paymentLinks.id, id)).get() ?? notFound("Payment link");

	return {
		get,

		create(input: PaymentLinkInput): PaymentLink {
			const id = newId();
			const timestamp = now();
			db.insert(paymentLinks)
				.values({
					...input,
					id,
					status: "active",
					lastCheckedAt: null,
					createdAt: timestamp,
					updatedAt: timestamp,
				})
				.run();
			return get(id);
		},

		forInvoice(invoiceId: string): PaymentLink[] {
			return db
				.select()
				.from(paymentLinks)
				.where(eq(paymentLinks.invoiceId, invoiceId))
				.orderBy(desc(paymentLinks.createdAt))
				.all();
		},

		/** The link to send the client: the newest one still active. */
		activeFor(invoiceId: string): PaymentLink | null {
			return (
				db
					.select()
					.from(paymentLinks)
					.where(and(eq(paymentLinks.invoiceId, invoiceId), eq(paymentLinks.status, "active")))
					.orderBy(desc(paymentLinks.createdAt))
					.get() ?? null
			);
		},

		/** Every active link in the workspace, for the background status check. */
		active(): PaymentLink[] {
			return db
				.select()
				.from(paymentLinks)
				.where(eq(paymentLinks.status, "active"))
				.orderBy(asc(paymentLinks.createdAt))
				.all();
		},

		setStatus(id: string, status: PaymentLinkStatus): PaymentLink {
			get(id);
			const timestamp = now();
			db.update(paymentLinks)
				.set({ status, updatedAt: timestamp })
				.where(eq(paymentLinks.id, id))
				.run();
			return get(id);
		},

		markChecked(id: string): void {
			db.update(paymentLinks).set({ lastCheckedAt: now() }).where(eq(paymentLinks.id, id)).run();
		},
	};
}
