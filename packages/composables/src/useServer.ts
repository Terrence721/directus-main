import { useAuthStore, useServerStore } from '@directus/stores';
import { storeToRefs } from 'pinia';

const DEFAULT_API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8055';

/** Derives the API base URL from server info, falling back to the env-configured or local dev default. */
export function resolveApiBaseUrl(): string {
	const store = useServerStore();
	const info = store.info;
	return info?.projectLogoUrl ?? DEFAULT_API_URL;
}

/**
 * Builds an `Authorization` header for data requests from the current session.
 *
 * The demo api/ is auth-less, so returning `null` (no header) keeps it working; real Directus
 * requires the Bearer token or every item/collection/file request 401s. Returns `null` when there
 * is no active session or when the store is unavailable (e.g. mocked in isolation), so callers can
 * spread `...(authHeaders() ?? {})` safely.
 */
export function authHeaders(): { Authorization: string } | null {
	try {
		const session = useAuthStore().session;
		return session ? { Authorization: `Bearer ${session.accessToken}` } : null;
	} catch {
		return null;
	}
}

/**
 * Composable that provides a minimal, type-safe API around the Pinia server store.
 * Returns the server info (as a ref, so it stays reactive) and a helper to set it.
 *
 * @example
 * import { useServer } from '@directus/composables';
 *
 * const { info, setInfo } = useServer();
 * console.log(info.value?.projectName);
 */
export function useServer() {
	const server = useServerStore();
	const { info } = storeToRefs(server);

	return {
		/** The current server info as a ref, or null if not yet fetched. */
		info,
		/** Sets the server info in the store. */
		setInfo: server.setInfo,
	};
}
