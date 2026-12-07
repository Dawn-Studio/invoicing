import {
	type InvoiceFormat,
	type InvoiceLocale,
	invoiceFormat,
	LEGACY_INVOICE_LOCALE,
} from "@dawnstudio/core";
import { createContext, useContext } from "react";

/**
 * Words printed on invoices, per language. Placeholders shown only while editing a draft
 * ("Choose a client") are app UI and stay in English.
 *
 * Issued invoices render with these, so changing a word changes how old invoices print:
 * fix mistakes, but don't reword for style.
 */
export interface InvoiceText {
	invoice: string;
	/** "No." before the number, as in "No. INV-0042". */
	numberSign: string;
	invoiceNumber: string;
	number: string;
	from: string;
	billTo: string;
	billedTo: string;
	addressedTo: string;
	date: string;
	issued: string;
	due: string;
	payableBy: string;
	/** Before a date: "by 3 December 2026". */
	by: string;
	currency: string;
	amountDue: string;
	totalDue: string;
	pleasePay: string;
	subtotal: string;
	discount: string;
	tax: string;
	taxId: string;
	description: string;
	quantity: string;
	unit: string;
	rate: string;
	amount: string;
	paymentDetails: string;
	payTo: string;
	/** Heading over the payment account next to the amount: "Please pay €X / To: IBAN…". */
	toAccount: string;
	terms: string;
	parties: string;
	work: string;
}

const en: InvoiceText = {
	invoice: "Invoice",
	numberSign: "No.",
	invoiceNumber: "Invoice no.",
	number: "Number",
	from: "From",
	billTo: "Bill to",
	billedTo: "Billed to",
	addressedTo: "Addressed to",
	date: "Date",
	issued: "Issued",
	due: "Due",
	payableBy: "Payable by",
	by: "by",
	currency: "Currency",
	amountDue: "Amount due",
	totalDue: "Total due",
	pleasePay: "Please pay",
	subtotal: "Subtotal",
	discount: "Discount",
	tax: "Tax",
	taxId: "Tax ID",
	description: "Description",
	quantity: "Qty",
	unit: "Unit",
	rate: "Rate",
	amount: "Amount",
	paymentDetails: "Payment details",
	payTo: "Pay to",
	toAccount: "To",
	terms: "Terms",
	parties: "Parties",
	work: "Work",
};

const de: InvoiceText = {
	invoice: "Rechnung",
	numberSign: "Nr.",
	invoiceNumber: "Rechnungsnr.",
	number: "Nummer",
	from: "Von",
	billTo: "Rechnung an",
	billedTo: "Rechnung an",
	addressedTo: "An",
	date: "Datum",
	issued: "Rechnungsdatum",
	due: "Fällig am",
	payableBy: "Zahlbar bis",
	by: "bis",
	currency: "Währung",
	amountDue: "Fälliger Betrag",
	totalDue: "Gesamtbetrag",
	pleasePay: "Bitte zahlen Sie",
	subtotal: "Zwischensumme",
	discount: "Rabatt",
	tax: "USt.",
	taxId: "USt-IdNr.",
	description: "Beschreibung",
	quantity: "Menge",
	unit: "Einheit",
	rate: "Preis",
	amount: "Betrag",
	paymentDetails: "Bankverbindung",
	payTo: "Zahlung an",
	toAccount: "Auf das Konto",
	terms: "Bedingungen",
	parties: "Parteien",
	work: "Leistungen",
};

const fr: InvoiceText = {
	invoice: "Facture",
	numberSign: "N°",
	invoiceNumber: "Facture n°",
	number: "Numéro",
	from: "De",
	billTo: "Facturé à",
	billedTo: "Facturé à",
	addressedTo: "À l'attention de",
	date: "Date",
	issued: "Émise le",
	due: "Échéance",
	payableBy: "Payable avant le",
	by: "avant le",
	currency: "Devise",
	amountDue: "Montant dû",
	totalDue: "Total à payer",
	pleasePay: "Montant à régler",
	subtotal: "Sous-total",
	discount: "Remise",
	tax: "TVA",
	taxId: "N° TVA",
	description: "Description",
	quantity: "Qté",
	unit: "Unité",
	rate: "Prix unitaire",
	amount: "Montant",
	paymentDetails: "Coordonnées bancaires",
	payTo: "Payer à",
	toAccount: "Sur le compte",
	terms: "Conditions",
	parties: "Parties",
	work: "Prestations",
};

const es: InvoiceText = {
	invoice: "Factura",
	numberSign: "N.º",
	invoiceNumber: "Factura n.º",
	number: "Número",
	from: "De",
	billTo: "Facturar a",
	billedTo: "Facturado a",
	addressedTo: "Dirigido a",
	date: "Fecha",
	issued: "Emitida",
	due: "Vencimiento",
	payableBy: "Pagadera antes del",
	by: "antes del",
	currency: "Moneda",
	amountDue: "Importe a pagar",
	totalDue: "Total a pagar",
	pleasePay: "Importe a pagar",
	subtotal: "Subtotal",
	discount: "Descuento",
	tax: "IVA",
	taxId: "NIF",
	description: "Descripción",
	quantity: "Cant.",
	unit: "Unidad",
	rate: "Precio",
	amount: "Importe",
	paymentDetails: "Datos de pago",
	payTo: "Pagar a",
	toAccount: "A la cuenta",
	terms: "Condiciones",
	parties: "Partes",
	work: "Trabajo",
};

const nl: InvoiceText = {
	invoice: "Factuur",
	numberSign: "Nr.",
	invoiceNumber: "Factuurnr.",
	number: "Nummer",
	from: "Van",
	billTo: "Factuur aan",
	billedTo: "Gefactureerd aan",
	addressedTo: "Ter attentie van",
	date: "Datum",
	issued: "Factuurdatum",
	due: "Vervaldatum",
	payableBy: "Te betalen vóór",
	by: "vóór",
	currency: "Valuta",
	amountDue: "Te betalen",
	totalDue: "Totaal te betalen",
	pleasePay: "Te betalen",
	subtotal: "Subtotaal",
	discount: "Korting",
	tax: "Btw",
	taxId: "Btw-nummer",
	description: "Omschrijving",
	quantity: "Aantal",
	unit: "Eenheid",
	rate: "Tarief",
	amount: "Bedrag",
	paymentDetails: "Betaalgegevens",
	payTo: "Betalen aan",
	toAccount: "Op rekening",
	terms: "Voorwaarden",
	parties: "Partijen",
	work: "Werkzaamheden",
};

const pl: InvoiceText = {
	invoice: "Faktura",
	numberSign: "Nr",
	invoiceNumber: "Faktura nr",
	number: "Numer",
	from: "Sprzedawca",
	billTo: "Nabywca",
	billedTo: "Nabywca",
	addressedTo: "Nabywca",
	date: "Data",
	issued: "Data wystawienia",
	due: "Termin płatności",
	payableBy: "Termin płatności",
	by: "do",
	currency: "Waluta",
	amountDue: "Do zapłaty",
	totalDue: "Razem do zapłaty",
	pleasePay: "Do zapłaty",
	subtotal: "Suma częściowa",
	discount: "Rabat",
	tax: "VAT",
	taxId: "NIP",
	description: "Opis",
	quantity: "Ilość",
	unit: "J.m.",
	rate: "Cena",
	amount: "Wartość",
	paymentDetails: "Dane do przelewu",
	payTo: "Zapłać na",
	toAccount: "Na konto",
	terms: "Warunki",
	parties: "Strony",
	work: "Usługi",
};

const uk: InvoiceText = {
	invoice: "Рахунок",
	numberSign: "№",
	invoiceNumber: "Рахунок №",
	number: "Номер",
	from: "Постачальник",
	billTo: "Платник",
	billedTo: "Платник",
	addressedTo: "Платник",
	date: "Дата",
	issued: "Дата виставлення",
	due: "Сплатити до",
	payableBy: "Сплатити до",
	by: "до",
	currency: "Валюта",
	amountDue: "До сплати",
	totalDue: "Разом до сплати",
	pleasePay: "До сплати",
	subtotal: "Проміжний підсумок",
	discount: "Знижка",
	tax: "ПДВ",
	taxId: "Податковий номер",
	description: "Опис",
	quantity: "К-сть",
	unit: "Од.",
	rate: "Ціна",
	amount: "Сума",
	paymentDetails: "Платіжні реквізити",
	payTo: "Реквізити",
	toAccount: "На рахунок",
	terms: "Умови",
	parties: "Сторони",
	work: "Роботи",
};

export const INVOICE_TEXT: Record<InvoiceLocale, InvoiceText> = {
	"en-GB": en,
	"en-US": en,
	"de-DE": de,
	"fr-FR": fr,
	"es-ES": es,
	"nl-NL": nl,
	"pl-PL": pl,
	"uk-UA": uk,
};

export interface InvoiceLocaleValue extends InvoiceFormat {
	t: InvoiceText;
}

const values = new Map<InvoiceLocale, InvoiceLocaleValue>();

/** Cached, so the context value keeps its identity across renders. */
export function invoiceLocaleValue(locale: InvoiceLocale): InvoiceLocaleValue {
	let value = values.get(locale);
	if (!value) {
		value = { ...invoiceFormat(locale), t: INVOICE_TEXT[locale] };
		values.set(locale, value);
	}
	return value;
}

export const InvoiceLocaleContext = createContext<InvoiceLocaleValue>(
	invoiceLocaleValue(LEGACY_INVOICE_LOCALE),
);

/** Words and formats for the invoice being rendered (set by `InvoiceDocument`). */
export const useInvoiceLocale = () => useContext(InvoiceLocaleContext);
