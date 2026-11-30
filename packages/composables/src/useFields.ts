import { isRef, ref, watch } from 'vue';
import { normalizeFieldList } from './apiCompat.js';
import { authHeaders, resolveApiBaseUrl } from './useServer.js';

export type { NormalizedField } from './apiCompat.js';

/**
 * Composable that fetches a collection's fields from the server API.
 *
 * Real Directus `GET /collections` responses carry no embedded field list, so the items UI
 * resolves column headers (and the create/edit form inputs) through this endpoint instead.
 * `normalizeFieldList` handles both the demo api/ shape and Directus' rows
 * (`{ data: [{ field, type }] }`), mapping `field` → `name`.
 *
 * Accepts a plain collection name or a `Ref<string>`; a ref re-fetches whenever it changes
 * (e.g. the user switches collections in the sidebar).
 */
export function useFields(collection: import('vue').Ref<string> | string) {
	const data = ref<Array<{ name: string; type: string }>>([]);
	const loading = ref(false);
	const error = ref<Error | null>(null);

	const source = isRef(collection) ? collection : ref(collection);

	async function fetchFields() {
		const coll = source.value;
		if (!coll) return;
		loading.value = true;
		error.value = null;
		try {
			const url = `${resolveApiBaseUrl()}/fields/${encodeURIComponent(coll)}`;
			const auth = authHeaders();
			const resp = auth ? await fetch(url, { headers: auth }) : await fetch(url);
			if (!resp.ok) throw new Error(`Failed to fetch fields: ${resp.status}`);
			const result = await resp.json();
			data.value = normalizeFieldList(result);
		} catch (err) {
			error.value = err instanceof Error ? err : new Error('Unknown error');
			data.value = [];
		} finally {
			loading.value = false;
		}
	}

	watch(source, fetchFields, { immediate: true });

	return { data, loading, error, fetchFields };
}
