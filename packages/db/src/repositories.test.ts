import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createConverter, DomainError, type ProfileInput } from "@dawnstudio/core";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type OpenedDatabase, openDatabase } from "./database";
import { createRepositories, type Repositories } from "./repositories";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

const profileInput: ProfileInput = {
	name: "Dawn Studio",
	email: "hello@dawn.studio",
	defaultCurrency: "EUR",
	paymentTermsDays: 14,
	numberPattern: "INV-{YYYY}-{SEQ:4}",
};

let database: OpenedDatabase;
let repos: Repositories;
let clock: number;

beforeEach(() => {
	database = openDatabase({ file: ":memory:", migrationsFolder });
	clock = 1_800_000_000_000;
	repos = createRepositories(database.db, { now: () => clock++, today: () => "2026-11-17" });
});

afterEach(() => database.close());

const expectDomainError = (fn: () => unknown, code: DomainError["code"]) => {
	try {
		fn();
	} catch (error) {
		expect(error).toBeInstanceOf(DomainError);
		expect((error as DomainError).code).toBe(code);
		return;
	}
	throw new Error(`Expected a ${code} error`);
};

describe("profile", () => {
	it("is empty until saved, then updates in place", () => {
		expect(repos.profile.get()).toBeNull();
		const created = repos.profile.save(profileInput);
		expect(created).toMatchObject({ name: "Dawn Studio", nextSequence: 1, logoFile: null });
		const updated = repos.profile.save({ ...profileInput, name: "Dawn Studio Lda" });
		expect(updated.id).toBe(created.id);
		expect(repos.profile.get()?.name).toBe("Dawn Studio Lda");
	});

	it("validates input", () => {
		expect(() => repos.profile.save({ ...profileInput, numberPattern: "INV" })).toThrow(/SEQ/);
		expect(() => repos.profile.save({ ...profileInput, defaultCurrency: "ABC" })).toThrow(
			/currency/,
		);
	});
});

describe("clients", () => {
	it("creates, searches, updates and archives", () => {
		const acme = repos.clients.create({
			name: "Acme",
			email: "billing@acme.test",
			currency: "usd",
		});
		repos.clients.create({ name: "beta 100% Corp", contactName: "Jane" });
		expect(acme.currency).toBe("USD");

		expect(repos.clients.list().map((c) => c.name)).toEqual(["Acme", "beta 100% Corp"]);
		expect(repos.clients.list({ search: "jane" }).map((c) => c.name)).toEqual(["beta 100% Corp"]);
		expect(repos.clients.list({ search: "100%" })).toHaveLength(1);
		expect(repos.clients.list({ search: "_" })).toHaveLength(0);

		repos.clients.update(acme.id, { name: "Acme Inc" });
		repos.clients.archive(acme.id);
		expect(repos.clients.list().map((c) => c.name)).toEqual(["beta 100% Corp"]);
		expect(repos.clients.list({ includeArchived: true })).toHaveLength(2);
		expectDomainError(() => repos.clients.get("00000000-0000-7000-8000-000000000000"), "NOT_FOUND");
	});

	it("stores extra contacts", () => {
		const client = repos.clients.create({
			name: "Acme",
			contacts: [{ name: "Finance", email: "ap@acme.test" }],
		});
		expect(repos.clients.get(client.id).contacts).toEqual([
			{ name: "Finance", email: "ap@acme.test" },
		]);
		expect(repos.clients.create({ name: "Beta" }).contacts).toEqual([]);
		expect(() =>
			repos.clients.update(client.id, { name: "Acme", contacts: [{ name: "", email: "nope" }] }),
		).toThrow(/email/i);
	});

	it("imports many clients, skipping names that already exist", () => {
		repos.clients.create({ name: "Acme" });
		const result = repos.clients.importMany([
			{ name: "ACME" },
			{ name: "Beta", email: "b@beta.test" },
			{ name: "beta" },
			{ name: "Gamma" },
		]);
		expect(result).toEqual({ created: 2, skipped: ["ACME", "beta"] });
		expect(repos.clients.list().map((c) => c.name)).toEqual(["Acme", "Beta", "Gamma"]);
	});

	it("rolls back the whole import when a row is invalid", () => {
		expect(() =>
			repos.clients.importMany([{ name: "Beta" }, { name: "Bad", email: "nope" }]),
		).toThrow();
		expect(repos.clients.list()).toHaveLength(0);
	});
});

describe("payment accounts and tax rates", () => {
	it("keeps exactly one default payment account", () => {
		const eur = repos.paymentAccounts.create({ label: "Wise EUR", currency: "EUR" });
		expect(eur.isDefault).toBe(true);
		const usd = repos.paymentAccounts.create({
			label: "Wise USD",
			currency: "USD",
			isDefault: true,
		});
		expect(repos.paymentAccounts.get(eur.id).isDefault).toBe(false);
		expect(repos.paymentAccounts.list()[0]?.id).toBe(usd.id);
	});

	it("doesn't force a default tax rate", () => {
		const vat = repos.taxRates.create({ name: "VAT", rate: 2300 });
		expect(vat.isDefault).toBe(false);
		const reduced = repos.taxRates.create({ name: "Reduced", rate: 600, isDefault: true });
		repos.taxRates.update(vat.id, { name: "VAT", rate: 2300, isDefault: true });
		expect(repos.taxRates.get(reduced.id).isDefault).toBe(false);
	});
});

describe("invoices", () => {
	const setup = () => {
		repos.profile.save(profileInput);
		const client = repos.clients.create({ name: "Acme", currency: "USD", paymentTermsDays: 30 });
		const account = repos.paymentAccounts.create({
			label: "Wise USD",
			currency: "USD",
			details: [{ label: "Account", value: "123" }],
		});
		const vat = repos.taxRates.create({ name: "VAT", rate: 2000, note: "VAT 20%" });
		return { client, account, vat };
	};

	/** A draft for `clientId` (so it gets that client's defaults) with two line items. */
	const fillDraft = (clientId: string, taxRateId: string | null = null) => {
		const draft = repos.invoices.createDraft({ clientId });
		return repos.invoices.updateDraft(draft.id, {
			...draft,
			items: [
				{
					description: "Design",
					unit: "h",
					quantity: 10_000,
					unitPrice: 8_000,
					taxRateId,
					taxRate: taxRateId ? 2000 : 0,
				},
				{ description: "Hosting", quantity: 1_000, unitPrice: 2_000 },
			],
		});
	};

	it("sums what a client was billed, paid and still owes per currency", () => {
		const { client } = setup();
		expect(repos.clients.stats(client.id)).toEqual({
			invoiceCount: 0,
			draftCount: 0,
			lastIssueDate: null,
			totals: [],
		});

		const paid = repos.invoices.issue(fillDraft(client.id).id);
		repos.invoices.markPaid(paid.id);
		const open = repos.invoices.issue(fillDraft(client.id).id);
		const overdue = fillDraft(client.id);
		repos.invoices.updateDraft(overdue.id, {
			...overdue,
			issueDate: "2026-10-01",
			dueDate: "2026-10-15",
		});
		repos.invoices.issue(overdue.id);
		repos.invoices.void(repos.invoices.issue(fillDraft(client.id).id).id);
		fillDraft(client.id);

		const stats = repos.clients.stats(client.id);
		expect(stats).toMatchObject({ invoiceCount: 4, draftCount: 1, lastIssueDate: "2026-11-17" });
		expect(stats.totals).toEqual([
			{
				currency: "USD",
				billed: paid.total * 3,
				paid: paid.total,
				outstanding: open.total * 2,
				overdue: open.total,
			},
		]);
	});

	it("creates drafts with defaults from the client and profile", () => {
		const { client, account } = setup();
		const draft = repos.invoices.createDraft({ clientId: client.id });
		expect(draft).toMatchObject({
			status: "draft",
			number: null,
			currency: "USD",
			issueDate: "2026-11-17",
			dueDate: "2026-12-17",
			paymentAccountId: account.id,
			items: [],
		});
		expect(repos.invoices.events(draft.id).map((e) => e.type)).toEqual(["created"]);
	});

	it("recomputes totals when a draft is saved", () => {
		const { client, vat } = setup();
		const draft = fillDraft(client.id, vat.id);
		expect(draft.items.map((i) => [i.position, i.description])).toEqual([
			[0, "Design"],
			[1, "Hosting"],
		]);
		expect(draft).toMatchObject({ subtotal: 82_000, taxTotal: 16_000, total: 98_000 });
		expect(draft.taxes).toEqual([{ rate: 2000, base: 80_000, amount: 16_000 }]);
	});

	it("issues with the next number and a frozen snapshot", () => {
		const { client, vat } = setup();
		const draft = fillDraft(client.id, vat.id);
		const issued = repos.invoices.issue(draft.id);

		expect(issued).toMatchObject({ status: "issued", number: "INV-2026-0001" });
		expect(issued.snapshot).toMatchObject({
			number: "INV-2026-0001",
			issuer: { name: "Dawn Studio" },
			client: { name: "Acme" },
			paymentAccount: { label: "Wise USD" },
			totals: { total: 98_000 },
			taxNotes: ["VAT 20%"],
		});
		expect(repos.profile.get()?.nextSequence).toBe(2);

		// Later edits don't touch what was issued.
		repos.clients.update(client.id, { name: "Acme Renamed" });
		repos.profile.save({ ...profileInput, name: "New Name" });
		expect(repos.invoices.get(draft.id).snapshot?.client.name).toBe("Acme");
		expect(repos.invoices.get(draft.id).snapshot?.issuer.name).toBe("Dawn Studio");
		expect(repos.invoices.list()[0]?.clientName).toBe("Acme");

		expectDomainError(
			() => repos.invoices.updateDraft(draft.id, repos.invoices.get(draft.id)),
			"INVALID_STATE",
		);
		expectDomainError(() => repos.invoices.deleteDraft(draft.id), "INVALID_STATE");
	});

	it("numbers invoices sequentially and refuses duplicate numbers", () => {
		const { client } = setup();
		const first = fillDraft(client.id);
		const second = fillDraft(client.id);
		expect(repos.invoices.issue(first.id).number).toBe("INV-2026-0001");
		expect(repos.invoices.issue(second.id).number).toBe("INV-2026-0002");

		repos.profile.save({ ...profileInput, nextSequence: 2 });
		const third = fillDraft(client.id);
		expectDomainError(() => repos.invoices.issue(third.id), "CONFLICT");
		expect(repos.invoices.get(third.id).status).toBe("draft");
		expect(repos.profile.get()?.nextSequence).toBe(2);
	});

	it("won't issue incomplete drafts and leaves numbering untouched", () => {
		setup();
		const draft = repos.invoices.createDraft();
		expect(() => repos.invoices.issue(draft.id)).toThrow(/client/);
		expect(repos.profile.get()?.nextSequence).toBe(1);
	});

	it("records partial and full payments, and removes them", () => {
		const { client } = setup();
		const id = fillDraft(client.id).id;
		expectDomainError(() => repos.invoices.markPaid(id), "INVALID_STATE");
		const { total } = repos.invoices.issue(id);

		const partial = repos.invoices.recordPayment(id, {
			amount: 10_000,
			date: "2026-11-20",
			method: "Bank transfer",
		});
		expect(partial).toMatchObject({ status: "issued", amountPaid: 10_000, paidAt: null });
		expectDomainError(
			() => repos.invoices.recordPayment(id, { amount: total, date: "2026-11-20" }),
			"VALIDATION",
		);
		expectDomainError(
			() => repos.invoices.recordPayment(id, { amount: 1, date: "2026-01-01" }),
			"VALIDATION",
		);
		// Can't void an invoice with money on it.
		expectDomainError(() => repos.invoices.void(id), "INVALID_STATE");

		const paid = repos.invoices.markPaid(id);
		expect(paid).toMatchObject({ status: "paid", amountPaid: total });
		expect(paid.paidAt).not.toBeNull();
		expectDomainError(() => repos.invoices.markPaid(id), "INVALID_STATE");

		// Sorted by date: the "mark paid" payment is dated today, before the partial one.
		const [second, first] = repos.invoices.payments(id);
		expect([first?.amount, second?.amount]).toEqual([10_000, total - 10_000]);
		const reopened = repos.invoices.removePayment(second?.id ?? "");
		expect(reopened).toMatchObject({ status: "issued", amountPaid: 10_000, paidAt: null });
		repos.invoices.removePayment(first?.id ?? "");

		expect(repos.invoices.void(id, "Wrong client").status).toBe("void");
		expect(repos.invoices.events(id).map((e) => e.type)).toEqual([
			"created",
			"issued",
			"payment",
			"payment",
			"paid",
			"paymentRemoved",
			"unpaid",
			"paymentRemoved",
			"voided",
		]);
	});

	it("counts partial payments in client totals", () => {
		const { client } = setup();
		const id = fillDraft(client.id).id;
		const { total } = repos.invoices.issue(id);
		repos.invoices.recordPayment(id, { amount: 5_000, date: "2026-11-17" });
		const [usd] = repos.clients.stats(client.id).totals;
		expect(usd).toMatchObject({ billed: total, paid: 5_000, outstanding: total - 5_000 });
	});

	it("duplicates into a fresh draft and deletes drafts", () => {
		const { client } = setup();
		const source = repos.invoices.issue(fillDraft(client.id).id);
		const copy = repos.invoices.duplicate(source.id);
		expect(copy).toMatchObject({
			status: "draft",
			number: null,
			clientId: client.id,
			total: source.total,
		});
		expect(copy.items.map((i) => i.description)).toEqual(["Design", "Hosting"]);
		expect(copy.dueDate).toBe("2026-12-17");

		repos.invoices.deleteDraft(copy.id);
		expectDomainError(() => repos.invoices.get(copy.id), "NOT_FOUND");
		expect(repos.invoices.events(copy.id)).toEqual([]);
	});

	it("lists with status, client and search filters", () => {
		const { client } = setup();
		const other = repos.clients.create({ name: "Globex" });
		const issued = repos.invoices.issue(fillDraft(client.id).id);
		fillDraft(other.id);

		expect(repos.invoices.list()).toHaveLength(2);
		expect(repos.invoices.list({ status: ["draft"] }).map((i) => i.clientName)).toEqual(["Globex"]);
		expect(repos.invoices.list({ clientId: client.id }).map((i) => i.id)).toEqual([issued.id]);
		expect(repos.invoices.list({ search: "0001" }).map((i) => i.id)).toEqual([issued.id]);
		expect(repos.invoices.list({ search: "glob" })).toHaveLength(1);
	});

	it("filters by currency, period and line text", () => {
		const { client } = setup();
		const usd = fillDraft(client.id);
		const eur = repos.invoices.createDraft({ clientId: client.id });
		repos.invoices.updateDraft(eur.id, {
			...eur,
			currency: "EUR",
			issueDate: "2026-01-15",
			dueDate: "2026-01-29",
			items: [{ description: "Logo refresh", quantity: 1_000, unitPrice: 50_000 }],
		});

		expect(repos.invoices.list({ currency: "EUR" }).map((i) => i.id)).toEqual([eur.id]);
		expect(repos.invoices.list({ from: "2026-11-01", to: "2026-11-30" }).map((i) => i.id)).toEqual([
			usd.id,
		]);
		expect(repos.invoices.list({ search: "logo" }).map((i) => i.id)).toEqual([eur.id]);
		expect(repos.invoices.list({ search: "hosting" }).map((i) => i.id)).toEqual([usd.id]);
	});

	it("marks several invoices paid, skipping ones that aren't open", () => {
		const { client } = setup();
		const a = repos.invoices.issue(fillDraft(client.id).id);
		const b = repos.invoices.issue(fillDraft(client.id).id);
		const draft = fillDraft(client.id);
		expect(repos.invoices.markPaidMany([a.id, b.id, draft.id])).toEqual({ paid: 2, skipped: 1 });
		expect(repos.invoices.get(a.id).status).toBe("paid");
		expect(repos.invoices.get(draft.id).status).toBe("draft");
	});

	it("protects clients that invoices refer to", () => {
		const { client } = setup();
		fillDraft(client.id);
		let error: unknown;
		try {
			database.db.run(sql`DELETE FROM clients`);
		} catch (caught) {
			error = caught;
		}
		// Drizzle wraps the SQLite error; the constraint message is on `cause`.
		expect(String((error as Error | undefined)?.cause)).toMatch(/FOREIGN KEY/);
	});
});

describe("database file", () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "invoicing-db-"));
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it("persists data, reapplies migrations idempotently and snapshots", () => {
		const file = join(dir, "invoicing.db");
		const first = openDatabase({ file, migrationsFolder });
		createRepositories(first.db).profile.save(profileInput);
		first.snapshot(join(dir, "backup.db"));
		first.close();

		const second = openDatabase({ file, migrationsFolder });
		expect(createRepositories(second.db).profile.get()?.name).toBe("Dawn Studio");
		expect(second.integrityCheck()).toBe("ok");
		second.close();

		const restored = openDatabase({ file: join(dir, "backup.db"), migrationsFolder });
		expect(createRepositories(restored.db).profile.get()?.name).toBe("Dawn Studio");
		restored.close();
	});

	it("snapshots an existing database before migrating it, not a new one", () => {
		// An "older app": only the first migration.
		const older = join(dir, "older-migrations");
		mkdirSync(join(older, "meta"), { recursive: true });
		const journal = JSON.parse(readFileSync(join(migrationsFolder, "meta/_journal.json"), "utf8"));
		const firstEntry = journal.entries[0];
		writeFileSync(
			join(older, "meta/_journal.json"),
			JSON.stringify({ ...journal, entries: [firstEntry] }),
		);
		copyFileSync(
			join(migrationsFolder, `${firstEntry.tag}.sql`),
			join(older, `${firstEntry.tag}.sql`),
		);

		const file = join(dir, "invoicing.db");
		const calls: number[] = [];
		const beforeMigrate = ({
			pending,
			snapshot,
		}: {
			pending: number;
			snapshot: (to: string) => void;
		}) => {
			calls.push(pending);
			snapshot(join(dir, "pre-migration.db"));
		};
		const fresh = openDatabase({ file, migrationsFolder: older, beforeMigrate });
		createRepositories(fresh.db).settings.set("marker", "kept");
		fresh.close();
		expect(calls).toEqual([]);

		const upgraded = openDatabase({ file, migrationsFolder, beforeMigrate });
		upgraded.close();
		expect(calls).toEqual([journal.entries.length - 1]);
		expect(existsSync(join(dir, "pre-migration.db"))).toBe(true);

		// The snapshot is the old schema with the data in it.
		const copy = openDatabase({ file: join(dir, "pre-migration.db"), migrationsFolder: older });
		expect(createRepositories(copy.db).settings.get("marker")).toBe("kept");
		copy.close();

		// A failing hook stops the upgrade and leaves the file unmigrated.
		const other = join(dir, "other.db");
		openDatabase({ file: other, migrationsFolder: older }).close();
		expect(() =>
			openDatabase({
				file: other,
				migrationsFolder,
				beforeMigrate: () => {
					throw new Error("disk full");
				},
			}),
		).toThrow("disk full");
		// Closed before the test ends: Windows can't delete a file that's still open.
		const unmigrated = openDatabase({ file: other, migrationsFolder: older, beforeMigrate });
		expect(unmigrated.integrityCheck()).toBe("ok");
		unmigrated.close();
	});

	it("refuses data written by a newer version of the app", () => {
		const file = join(dir, "invoicing.db");
		const first = openDatabase({ file, migrationsFolder });
		first.db.run(
			sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('future', 99999999999999)`,
		);
		first.close();
		expectDomainError(() => openDatabase({ file, migrationsFolder }), "INVALID_STATE");
	});
});

describe("catalog", () => {
	it("saves, searches, edits and archives items", () => {
		const vat = repos.taxRates.create({ name: "VAT", rate: 2000 });
		const design = repos.catalog.create({
			description: "Design work",
			unit: "h",
			unitPrice: 9_500,
			currency: "eur",
			taxRateId: vat.id,
		});
		repos.catalog.create({ description: "Hosting", unit: "mo", unitPrice: 4_000, currency: "EUR" });
		expect(design).toMatchObject({ currency: "EUR", taxRateId: vat.id, archivedAt: null });
		expect(repos.catalog.list().map((i) => i.description)).toEqual(["Design work", "Hosting"]);
		expect(repos.catalog.list({ search: "host" }).map((i) => i.description)).toEqual(["Hosting"]);

		expect(repos.catalog.update(design.id, { ...design, unitPrice: 10_000 }).unitPrice).toBe(
			10_000,
		);
		expect(() => repos.catalog.create({ description: "", unitPrice: 1, currency: "EUR" })).toThrow(
			"Description is required",
		);

		repos.catalog.archive(design.id);
		expect(repos.catalog.list().map((i) => i.description)).toEqual(["Hosting"]);
		expect(repos.catalog.list({ includeArchived: true })).toHaveLength(2);
		repos.catalog.unarchive(design.id);
		expect(repos.catalog.list()).toHaveLength(2);
	});
});

describe("branding", () => {
	it("keeps branding apart from the profile details and fills defaults", () => {
		repos.profile.save(profileInput);
		expect(repos.profile.get()?.branding).toMatchObject({ template: "classic", paperSize: "a4" });
		repos.profile.setBranding({ accentColor: "#112233", template: "modern", paperSize: "letter" });
		// Saving the details form (with its older copy of branding) leaves branding alone.
		const saved = repos.profile.save({ ...profileInput, branding: { accentColor: "#000000" } });
		expect(saved.branding).toMatchObject({
			accentColor: "#112233",
			template: "modern",
			paperSize: "letter",
			font: "sans",
			footer: "",
		});
	});

	it("reads branding saved before the newer fields existed", () => {
		repos.profile.save(profileInput);
		database.db.run(
			sql`UPDATE business_profiles SET branding = '{"accentColor":"#4f46e5","template":"classic"}'`,
		);
		expect(repos.profile.get()?.branding).toEqual({
			accentColor: "#4f46e5",
			template: "classic",
			font: "sans",
			logoPosition: "left",
			paperSize: "a4",
			footer: "",
		});
	});
});

describe("reports", () => {
	const issueFor = (clientId: string, issueDate: string, dueDate: string, vat: string | null) => {
		const draft = repos.invoices.createDraft({ clientId });
		repos.invoices.updateDraft(draft.id, {
			...draft,
			issueDate,
			dueDate,
			items: [
				{
					description: "Design",
					quantity: 10_000,
					unitPrice: 8_000,
					taxRateId: vat,
					taxRate: vat ? 2000 : 0,
				},
				{ description: "Hosting", quantity: 1_000, unitPrice: 2_000 },
			],
		});
		return repos.invoices.issue(draft.id);
	};

	it("adds up outstanding, overdue, received and invoiced per currency", () => {
		repos.profile.save(profileInput);
		const acme = repos.clients.create({ name: "Acme", currency: "USD" });
		const globex = repos.clients.create({ name: "Globex", currency: "EUR" });
		const vat = repos.taxRates.create({ name: "VAT", rate: 2000 });

		const paid = issueFor(acme.id, "2026-09-10", "2026-09-24", vat.id); // 980.00
		repos.invoices.recordPayment(paid.id, { amount: paid.total, date: "2026-10-02" });
		const overdue = issueFor(acme.id, "2026-10-01", "2026-10-15", null); // 820.00
		repos.invoices.recordPayment(overdue.id, { amount: 20_000, date: "2026-11-03" });
		issueFor(acme.id, "2026-11-10", "2026-12-10", vat.id);
		repos.invoices.void(issueFor(acme.id, "2026-11-11", "2026-12-11", null).id);
		issueFor(globex.id, "2026-11-12", "2026-12-12", null);
		repos.invoices.createDraft({ clientId: acme.id });

		const dashboard = repos.reports.dashboard({ fallback: "EUR" });
		expect(dashboard.currencies).toEqual(["USD", "EUR"]);
		// Kept apart per currency, the most used first; never added up.
		expect(dashboard).toMatchObject({
			currency: "USD",
			outstanding: {
				amounts: [
					{ currency: "USD", amount: 62_000 + 98_000 },
					{ currency: "EUR", amount: 82_000 },
				],
				count: 3,
			},
			overdue: { amounts: [{ currency: "USD", amount: 62_000 }], count: 1 },
			receivedThisMonth: { amounts: [{ currency: "USD", amount: 20_000 }], count: 1 },
			receivedLastMonth: { amounts: [{ currency: "USD", amount: 98_000 }], count: 1 },
			receivedThisYear: { amounts: [{ currency: "USD", amount: 118_000 }], count: 2 },
			invoicedThisYear: {
				amounts: [
					{ currency: "USD", amount: 98_000 + 82_000 + 98_000 },
					{ currency: "EUR", amount: 82_000 },
				],
				count: 4,
			},
			draftCount: 1,
		});
		expect(dashboard.overdueInvoices.map((i) => i.id)).toEqual([overdue.id]);
		expect(dashboard.months.map((m) => m.currency)).toEqual(["USD", "EUR"]);
		const usdMonths = dashboard.months[0]?.months ?? [];
		expect(usdMonths).toHaveLength(12);
		expect(usdMonths.at(-1)).toEqual({ month: "2026-11", invoiced: 98_000, received: 20_000 });
		expect(usdMonths.at(-3)).toEqual({ month: "2026-09", invoiced: 98_000, received: 0 });
		expect(dashboard.months[1]?.months.at(-1)).toEqual({
			month: "2026-11",
			invoiced: 82_000,
			received: 0,
		});

		const q4 = repos.reports.period({ fallback: "EUR", from: "2026-10-01", to: "2026-12-31" });
		expect(q4).toMatchObject({
			currency: "USD",
			invoiced: { amount: 82_000 + 98_000, count: 2 },
			received: { amount: 98_000 + 20_000, count: 2 },
			taxTotal: 16_000,
		});
		// Received counts the September invoice's October payment; invoiced doesn't.
		expect(q4.clients).toEqual([
			{
				clientId: acme.id,
				name: "Acme",
				invoiceCount: 2,
				invoiced: 180_000,
				received: 118_000,
				outstanding: 160_000,
			},
		]);
		expect(q4.taxes).toEqual([
			{ rate: 2000, base: 80_000, amount: 16_000, invoiceCount: 1 },
			{ rate: 0, base: 82_000 + 2_000, amount: 0, invoiceCount: 2 },
		]);

		const rows = repos.reports.invoicesForExport({ from: "2026-11-01", to: "2026-11-30" });
		expect(rows.map((r) => [r.status, r.clientName, r.items.length])).toEqual([
			["issued", "Acme", 2],
			["void", "Acme", 2],
			["issued", "Globex", 2],
		]);
		expect(repos.reports.paymentsForExport({ from: "2026-10-01", to: "2026-10-31" })).toEqual([
			expect.objectContaining({ date: "2026-10-02", clientName: "Acme", amount: 98_000 }),
		]);
	});
});

describe("dashboard today", () => {
	it("lists what's due this week, today's payments, recent drafts and activity", () => {
		repos.profile.save(profileInput);
		const acme = repos.clients.create({ name: "Acme", currency: "USD" });
		const issue = (dueDate: string, unitPrice: number) => {
			const draft = repos.invoices.createDraft({ clientId: acme.id });
			repos.invoices.updateDraft(draft.id, {
				...draft,
				issueDate: "2026-11-01",
				dueDate,
				items: [{ description: "Work", quantity: 1_000, unitPrice }],
			});
			return repos.invoices.issue(draft.id);
		};
		issue("2026-11-10", 1_000); // overdue
		const today = issue("2026-11-17", 2_000);
		const friday = issue("2026-11-21", 3_000);
		const lastDay = issue("2026-11-24", 4_000);
		issue("2026-11-25", 5_000); // just past the week
		repos.invoices.recordPayment(friday.id, { amount: 500, date: "2026-11-17" });
		repos.invoices.recordPayment(today.id, { amount: 100, date: "2026-11-16" });
		const draft = repos.invoices.createDraft({ clientId: acme.id });

		const report = repos.reports.dashboard({ fallback: "USD" });
		expect(report.today).toBe("2026-11-17");
		expect(report.dueSoon.map((i) => i.id)).toEqual([today.id, friday.id, lastDay.id]);
		expect(report.dueSoonTotal).toEqual({
			amounts: [{ currency: "USD", amount: 1_900 + 2_500 + 4_000 }],
			count: 3,
		});
		expect(report.receivedToday).toEqual({ amounts: [{ currency: "USD", amount: 500 }], count: 1 });
		expect(report.drafts.map((i) => i.id)).toEqual([draft.id]);
		// Newest first; drafts being created isn't news.
		expect(report.activity.slice(0, 3).map((e) => [e.type, e.number])).toEqual([
			["payment", today.number],
			["payment", friday.number],
			["issued", expect.any(String)],
		]);
		expect(report.activity[0]).toMatchObject({ clientName: "Acme", currency: "USD" });
		expect(report.activity.some((e) => e.type === "created")).toBe(false);
	});
});

describe("converted reports", () => {
	it("adds every currency up in the workspace's, each at the right day's rate", () => {
		repos.profile.save(profileInput);
		const acme = repos.clients.create({ name: "Acme", currency: "USD" });
		const globex = repos.clients.create({ name: "Globex", currency: "EUR" });
		const issue = (clientId: string, issueDate: string, unitPrice: number) => {
			const draft = repos.invoices.createDraft({ clientId });
			repos.invoices.updateDraft(draft.id, {
				...draft,
				issueDate,
				dueDate: "2026-12-31",
				items: [{ description: "Work", quantity: 1_000, unitPrice }],
			});
			return repos.invoices.issue(draft.id);
		};
		const usd = issue(acme.id, "2026-11-02", 22_000); // 220.00 USD
		issue(globex.id, "2026-11-03", 10_000); // 100.00 EUR
		repos.invoices.recordPayment(usd.id, { amount: 11_000, date: "2026-11-16" });

		// 1 EUR = 1.10 USD until the 16th, then 1.00 USD; reporting in EUR.
		const conversion = {
			converter: createConverter(
				{ base: "EUR", days: { "2026-11-02": { USD: 1.1 }, "2026-11-16": { USD: 1 } } },
				"EUR",
			),
			info: { currency: "EUR", source: "Test", asOf: "2026-11-16" },
		};

		const dashboard = repos.reports.dashboard({ fallback: "EUR", conversion });
		expect(dashboard).toMatchObject({
			currency: "EUR",
			conversion: conversion.info,
			// Open balances at today's rate: 110.00 USD = 110.00 EUR, plus 100.00 EUR.
			outstanding: { amounts: [{ currency: "EUR", amount: 21_000 }], count: 2 },
			// The payment at its day's rate (the 16th): 110.00 USD = 110.00 EUR.
			receivedThisMonth: { amounts: [{ currency: "EUR", amount: 11_000 }], count: 1 },
			// Issued at the 2nd's and 3rd's rate: 220.00 USD = 200.00 EUR, plus 100.00 EUR.
			invoicedThisYear: { amounts: [{ currency: "EUR", amount: 30_000 }], count: 2 },
		});
		expect(dashboard.months.map((m) => m.currency)).toEqual(["EUR"]);
		expect(dashboard.months[0]?.months.at(-1)).toEqual({
			month: "2026-11",
			invoiced: 30_000,
			received: 11_000,
		});

		const report = repos.reports.period({
			fallback: "EUR",
			from: "2026-11-01",
			to: "2026-11-30",
			conversion,
		});
		expect(report).toMatchObject({
			currency: "EUR",
			conversion: conversion.info,
			unconverted: [],
			invoiced: { amount: 30_000, count: 2 },
			received: { amount: 11_000, count: 1 },
		});
		expect(report.clients.map((c) => [c.name, c.invoiced, c.received, c.outstanding])).toEqual([
			["Acme", 20_000, 11_000, 11_000],
			["Globex", 10_000, 0, 10_000],
		]);

		// Asking for one currency shows it as invoiced, unconverted.
		expect(
			repos.reports.period({
				currency: "USD",
				fallback: "EUR",
				from: "2026-11-01",
				to: "2026-11-30",
				conversion,
			}),
		).toMatchObject({ currency: "USD", conversion: null, invoiced: { amount: 22_000 } });
	});

	it("keeps currencies without a rate apart", () => {
		repos.profile.save(profileInput);
		const client = repos.clients.create({ name: "Acme", currency: "XAF" });
		const draft = repos.invoices.createDraft({ clientId: client.id });
		repos.invoices.updateDraft(draft.id, {
			...draft,
			items: [{ description: "Work", quantity: 1_000, unitPrice: 5_000 }],
		});
		repos.invoices.issue(draft.id);
		const conversion = {
			converter: createConverter({ base: "EUR", days: { "2026-11-16": { USD: 1 } } }, "EUR"),
			info: { currency: "EUR", source: "Test", asOf: "2026-11-16" },
		};
		expect(repos.reports.dashboard({ fallback: "EUR", conversion }).outstanding.amounts).toEqual([
			{ currency: "XAF", amount: 5_000 },
		]);
		const report = repos.reports.period({
			fallback: "EUR",
			from: "2026-01-01",
			to: "2026-12-31",
			conversion,
		});
		expect(report).toMatchObject({ unconverted: ["XAF"], invoiced: { amount: 0, count: 0 } });
	});
});

describe("assistant chats", () => {
	it("saves, keeps the first title, lists newest first and deletes", () => {
		repos.assistantChats.save("a", { title: "First", messages: [{ id: "m1" }] });
		repos.assistantChats.save("b", { title: "Second", messages: [] });
		repos.assistantChats.save("a", { title: "Ignored", messages: [{ id: "m1" }, { id: "m2" }] });

		expect(repos.assistantChats.list().map((c) => c.id)).toEqual(["a", "b"]);
		const chat = repos.assistantChats.get("a");
		expect(chat.title).toBe("First");
		expect(chat.messages).toHaveLength(2);

		repos.assistantChats.rename("a", "Renamed");
		expect(repos.assistantChats.get("a").title).toBe("Renamed");

		repos.assistantChats.delete("a");
		expect(repos.assistantChats.find("a")).toBeNull();
		repos.assistantChats.deleteAll();
		expect(repos.assistantChats.list()).toEqual([]);
	});
});

describe("integrations", () => {
	const issuedInvoice = () => {
		repos.profile.save(profileInput);
		const client = repos.clients.create({ name: "Acme", currency: "EUR" });
		const draft = repos.invoices.createDraft({ clientId: client.id });
		repos.invoices.updateDraft(draft.id, {
			...draft,
			items: [{ description: "Design", quantity: 1_000, unitPrice: 50_000 }],
		});
		return repos.invoices.issue(draft.id);
	};

	const stripe = () =>
		repos.integrations.create({
			provider: "stripe",
			label: "Dawn Studio",
			config: {},
			secretRef: "ref-1",
			status: "connected",
		});

	it("stores connections without secrets and tracks their status", () => {
		const connection = stripe();
		expect(connection).toMatchObject({
			provider: "stripe",
			statusMessage: "",
			lastCheckedAt: null,
		});
		const broken = repos.integrations.setStatus(connection.id, "error", "Key rolled");
		expect(broken).toMatchObject({ status: "error", statusMessage: "Key rolled" });
		expect(broken.lastCheckedAt).not.toBeNull();
		expect(repos.integrations.update(connection.id, { label: "Stripe live" }).label).toBe(
			"Stripe live",
		);
		expect(repos.integrations.list()).toHaveLength(1);
	});

	it("keeps payment links on the invoice when their connection is removed", () => {
		const invoice = issuedInvoice();
		const connection = stripe();
		const link = repos.paymentLinks.create({
			invoiceId: invoice.id,
			connectionId: connection.id,
			provider: "stripe",
			externalId: "plink_1",
			url: "https://buy.stripe.com/1",
			amount: invoice.total,
			currency: "EUR",
		});
		expect(repos.paymentLinks.activeFor(invoice.id)?.id).toBe(link.id);
		expect(repos.paymentLinks.active()).toHaveLength(1);

		repos.integrations.delete(connection.id);
		expect(repos.paymentLinks.get(link.id).connectionId).toBeNull();

		repos.paymentLinks.setStatus(link.id, "inactive");
		expect(repos.paymentLinks.activeFor(invoice.id)).toBeNull();
		expect(repos.paymentLinks.forInvoice(invoice.id)).toHaveLength(1);
	});

	it("records a provider's payment once and marks the invoice paid", () => {
		const invoice = issuedInvoice();
		const payment = {
			amount: invoice.total,
			date: "2026-11-18",
			method: "Stripe",
			reference: "stripe:cs_1",
		};
		expect(repos.invoices.recordProviderPayment(invoice.id, payment)).toBe(true);
		expect(repos.invoices.recordProviderPayment(invoice.id, payment)).toBe(false);
		expect(repos.invoices.get(invoice.id).status).toBe("paid");
		expect(repos.invoices.payments(invoice.id)).toEqual([
			expect.objectContaining({
				amount: invoice.total,
				reference: "stripe:cs_1",
				method: "Stripe",
			}),
		]);
		expect(repos.invoices.events(invoice.id).map((e) => e.type)).toEqual([
			"created",
			"issued",
			"payment",
			"paid",
		]);
	});

	it("caps a provider's payment at the balance and skips closed invoices", () => {
		const invoice = issuedInvoice();
		repos.invoices.recordPayment(invoice.id, { amount: 20_000, date: "2026-11-17" });
		expect(
			repos.invoices.recordProviderPayment(invoice.id, {
				amount: invoice.total,
				date: "2026-01-01",
				method: "Stripe",
				reference: "stripe:cs_2",
			}),
		).toBe(true);
		const paid = repos.invoices.get(invoice.id);
		expect(paid).toMatchObject({ status: "paid", amountPaid: invoice.total });
		// Dated no earlier than the invoice.
		expect(repos.invoices.payments(invoice.id)[1]).toMatchObject({
			amount: invoice.total - 20_000,
			date: invoice.issueDate,
		});
		expect(
			repos.invoices.recordProviderPayment(invoice.id, {
				amount: 100,
				date: "2026-11-20",
				method: "Stripe",
				reference: "stripe:cs_3",
			}),
		).toBe(false);
	});

	it("notes payment links and integration sends in the timeline", () => {
		const invoice = issuedInvoice();
		repos.invoices.recordPaymentLink(invoice.id, "paymentLinkCreated", {
			provider: "Stripe",
			url: "https://buy.stripe.com/1",
		});
		repos.invoices.recordSent(invoice.id, { to: "#billing", reminder: false, via: "Slack" });
		expect(repos.invoices.events(invoice.id).slice(-2)).toEqual([
			expect.objectContaining({
				type: "paymentLinkCreated",
				payload: expect.objectContaining({ provider: "Stripe" }),
			}),
			expect.objectContaining({
				type: "sent",
				payload: { to: "#billing", reminder: false, via: "Slack" },
			}),
		]);
	});
});
