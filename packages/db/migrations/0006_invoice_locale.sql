ALTER TABLE `business_profiles` ADD `invoice_locale` text DEFAULT 'en-GB' NOT NULL;--> statement-breakpoint
ALTER TABLE `clients` ADD `invoice_locale` text;