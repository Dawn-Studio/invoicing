import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { app, safeStorage } from "electron";
import type { z } from "zod";

/**
 * A small JSON object kept encrypted with the OS keychain (Electron safeStorage: macOS
 * Keychain, Windows DPAPI, libsecret) in the user data folder. For secrets that belong to
 * this computer: they stay out of workspace files and backups, and never reach the renderer.
 */
export function secureStore<T extends Record<string, unknown>>(
	fileName: string,
	schema: z.ZodType<T>,
) {
	const file = () => join(app.getPath("userData"), fileName);
	let cache = {} as T;
	let loading: Promise<void> | null = null;
	let writing: Promise<void> = Promise.resolve();

	const store = {
		/** Reads and decrypts the file once; everything else uses the cached copy. */
		load(): Promise<void> {
			loading ??= (async () => {
				let bytes: Buffer;
				try {
					bytes = await readFile(file());
				} catch {
					return; // Nothing stored yet.
				}
				try {
					const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(bytes);
					cache = schema.parse(JSON.parse(result));
					if (shouldReEncrypt) await store.update({});
				} catch (error) {
					// A keychain change makes old secrets unreadable; the user connects again.
					console.error(`Couldn't read ${fileName}`, error);
				}
			})();
			return loading;
		},

		/** The contents as loaded (call `load` first). */
		read: (): T => cache,

		/** Saves a change; undefined values remove that entry. Writes happen one at a time. */
		update(patch: Partial<T>): Promise<void> {
			const next = { ...cache, ...patch } as T;
			for (const key of Object.keys(patch) as (keyof T)[]) {
				if (patch[key] === undefined) delete next[key];
			}
			cache = next;
			writing = writing
				.catch(() => {})
				.then(async () => {
					if (!(await safeStorage.isAsyncEncryptionAvailable())) {
						throw new Error("This computer can't store secrets safely (no keychain available)");
					}
					const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(next));
					await mkdir(dirname(file()), { recursive: true });
					const partial = `${file()}.partial`;
					await writeFile(partial, encrypted, { mode: 0o600 });
					await rename(partial, file());
					await chmod(file(), 0o600).catch(() => {
						// Windows: permissions come from the user profile folder.
					});
				});
			return writing;
		},
	};
	return store;
}
