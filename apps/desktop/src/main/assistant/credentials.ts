import { randomUUID } from "node:crypto";
import { z } from "zod";
import { secureStore } from "../secure-store";

/**
 * Provider credentials for this computer: the OpenRouter key and the ChatGPT tokens. They
 * belong to the person, not to a workspace, so they live outside workspace files and backups,
 * encrypted with the OS keychain (Electron safeStorage). Nothing here ever reaches the renderer.
 */

const chatgptSchema = z.object({
	accessToken: z.string(),
	refreshToken: z.string(),
	idToken: z.string().default(""),
	/** Unix ms. */
	expiresAt: z.number(),
	scopes: z.array(z.string()),
	email: z.string().nullable().default(null),
	subject: z.string().nullable().default(null),
});
export type ChatGptTokens = z.infer<typeof chatgptSchema>;

const credentialsSchema = z.object({
	/** This install's stable id for "Sign in with ChatGPT" (`ext_agent_host_id`). */
	hostId: z.string().optional(),
	/** The client id OpenAI issued on first sign-in; reused for every later sign-in. */
	chatgptClientId: z.string().optional(),
	chatgpt: chatgptSchema.optional(),
	openrouter: z
		.object({
			key: z.string(),
			via: z.enum(["oauth", "key"]),
		})
		.optional(),
});
export type Credentials = z.infer<typeof credentialsSchema>;

const store = secureStore("assistant-credentials.bin", credentialsSchema);

/** Reads and decrypts the stored credentials once; everything else uses the cached copy. */
export const loadCredentials = (): Promise<void> => store.load();

/** The credentials as loaded (call `loadCredentials` first). */
export const readCredentials = (): Credentials => store.read();

/** Saves a change; undefined values remove that entry. Writes happen one at a time. */
export const updateCredentials = (patch: Partial<Credentials>): Promise<void> =>
	store.update(patch);

/** A stable per-install id, created before the first ChatGPT sign-in and never changed. */
export async function hostId(): Promise<string> {
	const existing = store.read().hostId;
	if (existing) return existing;
	const id = `urn:uuid:${randomUUID()}`;
	await updateCredentials({ hostId: id });
	return id;
}
