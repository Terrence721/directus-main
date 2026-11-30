import { describe, expect, it } from 'vitest';
import {
	normalizeSession,
	normalizeServerInfo,
	normalizeUsers,
	normalizeCurrentUser,
	normalizeCollections,
	normalizeFiles,
	normalizeItemsList,
	extractRefreshToken,
} from './apiCompat';

describe('normalizeSession', () => {
	it('normalizes the demo flat shape', () => {
		const raw = { accessToken: 'demo-123', expiresAt: 1234567890 };
		const s = normalizeSession(raw);
		expect(s.accessToken).toBe('demo-123');
		expect(s.expiresAt).toBe(1234567890);
	});

	it('normalizes the Directus nested shape with relative expires', () => {
		const before = Date.now();
		const s = normalizeSession({ data: { access_token: 'jwt', refresh_token: 'r', expires: 900000 } });
		expect(s.accessToken).toBe('jwt');
		expect(s.expiresAt).toBeGreaterThan(before + 900000 - 2000);
		expect(s.expiresAt).toBeLessThanOrEqual(Date.now() + 900000 + 1000);
	});

	it('supports absolute expiresAt on a nested body', () => {
		const s = normalizeSession({ data: { access_token: 't', expiresAt: 999 } });
		expect(s.accessToken).toBe('t');
		expect(s.expiresAt).toBe(999);
	});
});

describe('extractRefreshToken', () => {
	it('returns the Directus refresh token', () => {
		expect(extractRefreshToken({ data: { access_token: 'a', refresh_token: 'r' } })).toBe('r');
	});

	it('returns null for the demo shape', () => {
		expect(extractRefreshToken({ accessToken: 'a', expiresAt: 1 })).toBeNull();
	});
});

describe('normalizeServerInfo', () => {
	it('passes through the demo flat shape', () => {
		const s = normalizeServerInfo({
			projectName: 'Directus Main Demo',
			projectLogoUrl: null,
			projectColor: '#563acc',
			authProviders: [{ name: 'Email / Password', driver: 'local' }],
			registrationEnabled: true,
		});
		expect(s.projectName).toBe('Directus Main Demo');
		expect(s.registrationEnabled).toBe(true);
		expect(s.authProviders).toHaveLength(1);
	});

	it('maps the Directus nested shape', () => {
		const s = normalizeServerInfo({
			data: {
				project: { project_name: 'My Site', project_logo: null, project_color: '#6644FF' },
				auth: { providers: [{ id: 'a', driver: 'local' }], registration: false },
			},
		});
		expect(s.projectName).toBe('My Site');
		expect(s.projectLogoUrl).toBeNull();
		expect(s.registrationEnabled).toBe(false);
		expect(s.authProviders).toEqual([{ name: 'Unknown', driver: 'local' }]);
	});

	it('surfaces a URL project_logo and ignores FK ids', () => {
		const url = normalizeServerInfo({ data: { project: { project_name: 'X', project_logo: 'https://x/logo.png' } } });
		const fk = normalizeServerInfo({ data: { project: { project_name: 'X', project_logo: 'some-file-id' } } });
		expect(url.projectLogoUrl).toBe('https://x/logo.png');
		expect(fk.projectLogoUrl).toBeNull();
	});
});

describe('normalizeUsers', () => {
	it('maps a Directus user list to the app shape', () => {
		const users = normalizeUsers({
			data: [{ id: 'u1', email: 'a@b.c', first_name: 'A', last_name: 'B', avatar: null }],
		});
		expect(users).toHaveLength(1);
		expect(users[0]).toMatchObject({ id: 'u1', email: 'a@b.c', firstName: 'A', lastName: 'B', avatarUrl: null });
	});

	it('handles the demo {data:[...]} and camelCase fields', () => {
		const users = normalizeUsers({ data: [{ id: 'u1', email: 'a@b.c', firstName: 'A', avatarUrl: 'http://x/y.png' }] });
		expect(users[0].firstName).toBe('A');
		expect(users[0].avatarUrl).toBe('http://x/y.png');
	});

	it('returns [] for empty input', () => {
		expect(normalizeUsers({ data: [] })).toEqual([]);
	});
});

describe('normalizeCurrentUser', () => {
	it('reads a {user:{...}} envelope', () => {
		const u = normalizeCurrentUser({ user: { id: 'u', email: 'e@x', firstName: 'F', lastName: 'L', avatarUrl: null } });
		expect(u).toMatchObject({ id: 'u', email: 'e@x', firstName: 'F' });
	});

	it('reads a Directus {data:{...}} user with snake_case', () => {
		const u = normalizeCurrentUser({ data: { id: 'u', email: 'e@x', first_name: 'F', last_name: 'L' } });
		expect(u.firstName).toBe('F');
		expect(u.lastName).toBe('L');
	});

	it('reads a bare user object', () => {
		const u = normalizeCurrentUser({ id: 'u', email: 'e@x' });
		expect(u.email).toBe('e@x');
	});
});

describe('normalizeCollections', () => {
	it('passes through the demo shape', () => {
		const c = normalizeCollections({
			data: [
				{ collection: 'demo_items', label: 'Demo Items', fields: [{ name: 'id', type: 'string' }], sampleCount: 3 },
			],
		});
		expect(c[0]).toMatchObject({ collection: 'demo_items', label: 'Demo Items', sampleCount: 3 });
		expect(c[0].fields).toEqual([{ name: 'id', type: 'string' }]);
	});

	it('maps the Directus shape; a plain display_template wins over the friendly fallback', () => {
		const c = normalizeCollections({
			data: [
				{
					collection: 'directus_items',
					meta: { display_template: 'Content Items' },
					fields: [
						{ field: 'id', type: 'uuid', meta: null },
						{ field: 'title', type: 'text', meta: null },
						{ field: 'published', type: 'boolean', meta: null },
					],
				},
			],
		});
		expect(c[0].collection).toBe('directus_items');
		expect(c[0].label).toBe('Content Items');
		expect(c[0].fields).toEqual([
			{ name: 'id', type: 'string' },
			{ name: 'title', type: 'string' },
			{ name: 'published', type: 'boolean' },
		]);
	});

	it('ignores a mustache display_template and falls back to a friendly label', () => {
		const c = normalizeCollections({
			data: [
				{
					collection: 'directus_items',
					meta: { display_template: '{{ title }}' },
					fields: [{ field: 'id', type: 'uuid', meta: null }],
				},
			],
		});
		expect(c[0].label).toBe('Directus Items');
	});

	it('falls back to a title-cased friendly label when no label is available', () => {
		const c = normalizeCollections({ data: [{ collection: 'demo_items' }] });
		expect(c[0].label).toBe('Demo Items');
	});

	it('maps Directus numeric/datetime types', () => {
		const c = normalizeCollections({
			data: [
				{
					collection: 'x',
					fields: [
						{ field: 'n', type: 'integer' },
						{ field: 'd', type: 'datetime' },
					],
				},
			],
		});
		expect(c[0].fields).toEqual([
			{ name: 'n', type: 'number' },
			{ name: 'd', type: 'datetime' },
		]);
	});
});

describe('normalizeFiles', () => {
	it('maps Directus created_on (ISO) to createdAt (epoch)', () => {
		const iso = new Date(2024, 0, 1).toISOString();
		const f = normalizeFiles({ data: [{ id: 'f1', filename: 'a.txt', created_on: iso }] });
		expect(f[0].createdAt).toBe(new Date(2024, 0, 1).getTime());
	});

	it('passes through demo createdAt epoch', () => {
		const f = normalizeFiles({ data: [{ id: 'f1', createdAt: 555 }] });
		expect(f[0].createdAt).toBe(555);
	});

	it('leaves records without a timestamp field unchanged', () => {
		const f = normalizeFiles({ data: [{ id: 'f1', name: 'test.jpg' }] });
		expect(f[0]).toEqual({ id: 'f1', name: 'test.jpg' });
	});
});

describe('normalizeItemsList', () => {
	it('reads the demo meta.totalCount', () => {
		const r = normalizeItemsList({ data: [{ id: '1' }, { id: '2' }], meta: { totalCount: 2 } });
		expect(r.items).toHaveLength(2);
		expect(r.total).toBe(2);
	});

	it('reads the Directus meta.total', () => {
		const r = normalizeItemsList({ data: [{ id: '1' }], meta: { total: 99, pageSize: 20, lastPage: 5 } });
		expect(r.items).toHaveLength(1);
		expect(r.total).toBe(99);
	});

	it('falls back to the row count when no meta is present', () => {
		const r = normalizeItemsList({ data: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] });
		expect(r.total).toBe(3);
	});
});
