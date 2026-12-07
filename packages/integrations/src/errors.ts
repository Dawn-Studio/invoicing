import type { IntegrationErrorKind } from "./types";

/**
 * A failed integration call with a message meant for the user ("Stripe didn't accept the
 * key"). `kind` lets the app tell a broken connection (auth, permission) from a passing
 * problem (network), which shouldn't mark the connection as broken.
 */
export class IntegrationError extends Error {
	readonly kind: IntegrationErrorKind;

	constructor(kind: IntegrationErrorKind, message: string, options?: { cause?: unknown }) {
		super(message, options);
		this.name = "IntegrationError";
		this.kind = kind;
	}

	/** The connection itself is at fault (bad key, missing permission, wrong settings). */
	get breaksConnection(): boolean {
		return this.kind === "auth" || this.kind === "permission" || this.kind === "config";
	}
}

const TIMEOUT_MS = 30_000;

/**
 * `fetch` with a timeout and network failures turned into an `IntegrationError` naming the
 * service. HTTP errors are left to the caller, which knows the provider's error format.
 */
export async function request(
	service: string,
	url: string,
	init: RequestInit & { signal?: AbortSignal } = {},
): Promise<Response> {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
	try {
		return await fetch(url, { ...init, signal });
	} catch (error) {
		if (init.signal?.aborted) throw error;
		throw new IntegrationError(
			"network",
			timeout.aborted
				? `${service} took too long to answer. Try again in a moment.`
				: `Couldn't reach ${service}. Check your internet connection.`,
			{ cause: error },
		);
	}
}

/** Parses a JSON body, or null when there isn't one. */
export async function readJson(response: Response): Promise<unknown> {
	const text = await response.text();
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
