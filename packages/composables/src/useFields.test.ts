import { describe, expect, it, vi, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import { nextTick, ref } from 'vue';
import { useFields } from './useFields';

const { resolveApiBaseUrl: mockResolveApiBaseUrl, authHeaders: mockAuthHeaders } = vi.hoisted(() => ({
	resolveApiBaseUrl: vi.fn(() => 'http://test-api.example.com'),
	// Real signature: ({ Authorization: string } | null) — null when no active session.
	authHeaders: vi.fn<() => { Authorization: string } | null>(() => null),
}));

vi.mock('./useServer', () => ({
	resolveApiBaseUrl: mockResolveApiBaseUrl,
	authHeaders: mockAuthHeaders,
}));

globalThis.fetch = vi.fn();

describe('useFields', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		vi.clearAllMocks();
		mockResolveApiBaseUrl.mockReturnValue('http://test-api.example.com');
		vi.mocked(globalThis.fetch).mockReset();
	});

	it('returns refs with default values', () => {
		// Empty collection: no fetch is scheduled, so the refs stay at their initial values.
		const { data, loading, error, fetchFields } = useFields('');
		expect(data.value).toEqual([]);
		expect(loading.value).toBe(false);
		expect(error.value).toBeNull();
		expect(fetchFields).toBeTypeOf('function');
	});

	it('fetches fields from the Directus /fields endpoint', async () => {
		const body = JSON.stringify({
			data: [
				{ field: 'id', type: 'integer' },
				{ field: 'title', type: 'string' },
			],
		});
		vi.mocked(globalThis.fetch).mockImplementation(() =>
			Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })),
		);

		const { fetchFields, data, loading, error } = useFields('posts');
		await fetchFields();

		expect(loading.value).toBe(false);
		expect(error.value).toBeNull();
		expect(data.value).toEqual([
			{ name: 'id', type: 'integer' },
			{ name: 'title', type: 'string' },
		]);
		expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2); // watch(mount) + explicit call
		expect(vi.mocked(globalThis.fetch).mock.calls.at(-1)?.[0]).toBe('http://test-api.example.com/fields/posts');
	});

	it('sends the auth header when a session exists', async () => {
		mockAuthHeaders.mockReturnValue({ Authorization: 'Bearer tok' });
		vi.mocked(globalThis.fetch).mockImplementation(() =>
			Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 })),
		);

		const { fetchFields } = useFields('posts');
		await fetchFields();

		// The watch(mount) fetch is the first call; both carry the sticky auth header.
		const init = vi.mocked(globalThis.fetch).mock.calls[0][1] as RequestInit | undefined;
		expect(init?.headers).toEqual({ Authorization: 'Bearer tok' });
	});

	it('sets error and clears data on failure', async () => {
		vi.mocked(globalThis.fetch).mockImplementation(() => Promise.resolve(new Response(null, { status: 403 })));

		const { fetchFields, data, error } = useFields('posts');
		await fetchFields();

		expect(error.value).toBeInstanceOf(Error);
		expect(error.value?.message).toContain('403');
		expect(data.value).toEqual([]);
	});

	it('re-fetches when a ref collection changes', async () => {
		vi.mocked(globalThis.fetch).mockImplementation(() =>
			Promise.resolve(new Response(JSON.stringify({ data: [{ field: 'id', type: 'integer' }] }), { status: 200 })),
		);

		const collection = ref('posts');
		const { data } = useFields(collection);

		// watch({ immediate: true }) fires synchronously, so the initial fetch is already in flight
		await vi.waitFor(() => expect(data.value.length).toBe(1));
		expect(vi.mocked(globalThis.fetch).mock.calls[0][0]).toBe('http://test-api.example.com/fields/posts');

		collection.value = 'users';
		await nextTick();
		await vi.waitFor(() => {
			expect(vi.mocked(globalThis.fetch).mock.calls.at(-1)?.[0]).toBe('http://test-api.example.com/fields/users');
		});
	});

	it('does not fetch for an empty collection', async () => {
		const { data } = useFields('');
		await nextTick();
		expect(data.value).toEqual([]);
		expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
	});
});
