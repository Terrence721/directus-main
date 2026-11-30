import { LOCAL_AUTH_DRIVER } from '@directus/constants';
import type { AuthProvider, CurrentUser, ServerInfo, Session } from '@directus/stores';

/**
 * Compatibility / normalization layer between the app's expected (demo `api/`) response shapes
 * and real Directus v11 response shapes.
 *
 * The demo Express API returns flat, camelCase payloads (`{ accessToken, expiresAt }`,
 * `{ projectName, ... }`). Real Directus returns nested, snake_case payloads
 * (`{ data: { access_token, refresh_token, expires } }`, `{ data: { project: { project_name } } }`).
 *
 * Every normalizer here is shape-detecting: it accepts either input form and emits the shape the
 * rest of the app expects. This keeps the demo API working unchanged while real Directus
 * (configured via `VITE_API_BASE_URL`) also works.
 */

type AnyRecord = Record<string, unknown>;

/** The Directus v11 wire format wraps successful bodies in a `data` envelope. */
function directusData(raw: unknown): AnyRecord | null {
	const r = raw as AnyRecord | null;
	if (!r || typeof r !== 'object') return null;
	if (r.data && typeof r.data === 'object') return r.data as AnyRecord;
	return null;
}

/** True when `raw` looks like a Directus v11 nested body rather than the flat demo shape. */
function looksLikeDirectus(raw: unknown): boolean {
	return directusData(raw) !== null;
}

/** Convert Directus' relative expiry (`expires`, ms from now) or the demo's absolute `expiresAt` to epoch ms. */
function resolveExpires(payload: AnyRecord): number {
	if (payload.expiresAt != null) return Number(payload.expiresAt);
	if (payload.expires != null) return Date.now() + Number(payload.expires);
	return Date.now() + 60 * 60 * 1000;
}

/**
 * Normalizes a login/register response into the app's `Session`.
 * Handles both the demo flat shape and Directus' nested `{data:{access_token, expires}}` shape.
 */
export function normalizeSession(raw: unknown): Session {
	if (raw && typeof raw === 'object' && !('data' in raw)) {
		const flat = raw as AnyRecord;
		const accessToken = (flat.accessToken ?? flat.access_token) as string;
		return { accessToken, expiresAt: resolveExpires(flat) };
	}
	const d = directusData(raw) ?? (raw as AnyRecord) ?? {};
	const accessToken = (d.access_token ?? d.accessToken) as string;
	return { accessToken, expiresAt: resolveExpires(d) };
}

/**
 * Extracts the Directus refresh token from a login/register response, or null when absent
 * (the demo API does not issue refresh tokens).
 */
export function extractRefreshToken(raw: unknown): string | null {
	const d = directusData(raw);
	if (!d) return null;
	const t = d.refresh_token ?? d.refreshToken;
	return typeof t === 'string' ? t : null;
}

/**
 * Normalizes `GET /server/info` into the app's `ServerInfo`.
 * Handles the demo flat shape and Directus' nested `{data:{project, auth}}` shape.
 */
export function normalizeServerInfo(raw: unknown): ServerInfo {
	if (!looksLikeDirectus(raw)) {
		const flat = (raw as AnyRecord) ?? {};
		return {
			projectName: (flat.projectName as string) ?? 'Directus Main Demo',
			projectLogoUrl: (flat.projectLogoUrl as string | null) ?? null,
			projectColor: (flat.projectColor as string | null) ?? null,
			authProviders: (flat.authProviders as AuthProvider[]) ?? [],
			registrationEnabled: Boolean(flat.registrationEnabled),
		};
	}

	const d = directusData(raw) ?? {};
	const project = (d.project as AnyRecord) ?? {};
	const auth = (d.auth as AnyRecord) ?? {};
	const rawProviders = Array.isArray(auth.providers) ? (auth.providers as AnyRecord[]) : [];

	const authProviders: AuthProvider[] = rawProviders.map((p) => ({
		name: (p.name as string) ?? 'Unknown',
		driver: (p.driver as string) ?? LOCAL_AUTH_DRIVER,
	}));

	// Directus `project_logo` is a file FK (string id) or null — only surface it if it's a real URL.
	const logo = project.project_logo as string | null;
	const projectLogoUrl = typeof logo === 'string' && /^https?:\/\//.test(logo) ? logo : null;

	return {
		projectName: (project.project_name as string) ?? 'Directus',
		projectLogoUrl,
		projectColor: (project.project_color as string | null) ?? null,
		authProviders: authProviders.length > 0 ? authProviders : [{ name: 'Email / Password', driver: LOCAL_AUTH_DRIVER }],
		registrationEnabled: Boolean(auth.registration),
	};
}

function normalizeUser(u: AnyRecord): CurrentUser {
	return {
		id: String(u.id ?? ''),
		email: (u.email as string) ?? '',
		firstName: (u.first_name ?? u.firstName ?? null) as string | null,
		lastName: (u.last_name ?? u.lastName ?? null) as string | null,
		avatarUrl: (typeof u.avatar === 'string' ? u.avatar : ((u.avatarUrl as string | null) ?? null)) as string | null,
	};
}

/** Normalizes a users list (`{data:[...]}` or a bare array) into `CurrentUser[]`. */
export function normalizeUsers(raw: unknown): CurrentUser[] {
	const r = raw as AnyRecord | unknown[] | null;
	const arr: unknown[] = Array.isArray(r)
		? r
		: Array.isArray((r as AnyRecord)?.data)
			? ((r as AnyRecord).data as unknown[])
			: [];
	return arr.map((u) => normalizeUser((u as AnyRecord) ?? {}));
}

/** Normalizes a single user body (`{user:{...}}`, `{data:{...}}`, or a bare user) into `CurrentUser`. */
export function normalizeCurrentUser(raw: unknown): CurrentUser {
	const r = raw as AnyRecord | null;
	if (!r) return { id: '', email: '', firstName: null, lastName: null, avatarUrl: null };
	if (r.user && typeof r.user === 'object') return normalizeUser(r.user as AnyRecord);
	if (r.data && typeof r.data === 'object' && !Array.isArray(r.data)) return normalizeUser(r.data as AnyRecord);
	return normalizeUser(r);
}

/** Maps a Directus field type to the app's `CollectionField['type']` (string/number/boolean/datetime). */
function mapFieldType(type: unknown): 'string' | 'number' | 'boolean' | 'datetime' {
	const t = String(type ?? 'string').toLowerCase();
	if (t.includes('int') || t.includes('float') || t.includes('decimal') || t.includes('double') || t === 'number')
		return 'number';
	if (t.includes('bool')) return 'boolean';
	if (t.includes('date') || t.includes('time')) return 'datetime';
	return 'string';
}

export interface NormalizedCollection {
	collection: string;
	label: string;
	fields: Array<{ name: string; type: 'string' | 'number' | 'boolean' | 'datetime' }>;
	sampleCount: number;
}

/**
 * Title-cases a table/collection name for display ("demo_items" → "Demo Items").
 * Real Directus responses carry no friendly collection name, so this is the label fallback
 * when neither `meta.display_template` (a plain one) nor a demo `label` is present.
 */
export function friendlyCollectionLabel(collection: string): string {
	return collection
		.replace(/[_-]+/g, ' ')
		.replace(/\b\w/g, (ch) => ch.toUpperCase())
		.trim();
}

/**
 * Normalizes `GET /collections` into the app's collection metadata.
 * Handles the demo shape (`fields:[{name,type}]`) and Directus' shape (`fields:[{field,type}], meta:{display_template}`).
 */
export function normalizeCollections(raw: unknown): NormalizedCollection[] {
	const r = (raw as AnyRecord) ?? {};
	const arr: AnyRecord[] = Array.isArray(r.data) ? (r.data as AnyRecord[]) : Array.isArray(r) ? (r as AnyRecord[]) : [];

	return arr.map((c) => {
		const fieldsRaw = Array.isArray(c.fields) ? (c.fields as AnyRecord[]) : [];
		const isDirectus = fieldsRaw.length > 0 && 'field' in fieldsRaw[0] && !('name' in fieldsRaw[0]);
		const fields = fieldsRaw.map((f) => {
			if (isDirectus) return { name: String(f.field ?? ''), type: mapFieldType(f.type) };
			return { name: String((f as AnyRecord).name ?? ''), type: mapFieldType((f as AnyRecord).type) };
		});
		const meta = (c.meta as AnyRecord) ?? {};
		const collection = String(c.collection ?? '');
		// display_template is only a usable label when it is a plain name; Directus frequently
		// stores a mustache template there ("{{ title }}") that would otherwise render literally.
		const displayTemplate = String(meta.display_template ?? '');
		const label =
			(displayTemplate && !displayTemplate.includes('{{') ? displayTemplate : '') ||
			(c.label as string) ||
			friendlyCollectionLabel(collection);
		// The demo api/ reports sampleCount on the collection itself; a real Directus install has no
		// notion of "samples", so 0 is the honest value there.
		const sampleCount = typeof c.sampleCount === 'number' ? c.sampleCount : 0;
		return {
			// Spread the raw record so backend-specific extras survive normalization (e.g. the
			// demo `meta.group` / `meta.singleton` used for sidebar grouping, or `children`).
			...c,
			collection,
			label,
			fields,
			sampleCount,
		};
	});
}

/**
 * Normalizes a file record into the app's file shape. Maps Directus' `created_on` (ISO string) to
 * `createdAt` (epoch ms); the demo api/ already emits `createdAt`. No `createdAt` is added when
 * the record carries no timestamp field, so records that don't track one pass through unchanged.
 */
export function normalizeFile(raw: unknown): AnyRecord {
	const d = directusData(raw) ?? (raw as AnyRecord) ?? {};
	const created = d.createdAt ?? d.created_on;
	const result = { ...d };
	if (created != null) {
		result.createdAt = typeof created === 'number' ? created : new Date(String(created)).getTime();
	}
	return result;
}

/** Normalizes a list of files (`{data:[...]}` or a bare array) into the app's file shape. */
export function normalizeFiles(raw: unknown): AnyRecord[] {
	const r = raw as AnyRecord | unknown[] | null;
	const arr: unknown[] = Array.isArray(r)
		? r
		: Array.isArray((r as AnyRecord)?.data)
			? ((r as AnyRecord).data as unknown[])
			: [];
	return arr.map((f) => normalizeFile(f));
}

export interface NormalizedField {
	name: string;
	type: string;
}

/**
 * Normalizes a collection's field list into `{ name, type }[]`.
 *
 * - demo api/ `GET /collections/{id}` embeds fields: `{ data: { fields: [{ name, type }] } }`
 * - Directus `GET /fields/{collection}` returns rows: `{ data: [{ field, type, meta, schema }] }`
 *
 * Shape-detects: rows carrying a `field` key are Directus' shape (`field` → `name`); the original
 * type string is preserved (not collapsed to string/number/…) so the UI's `json`/`timestamp`
 * field-type checks keep working.
 */
export function normalizeFieldList(raw: unknown): NormalizedField[] {
	const r = (raw as AnyRecord) ?? {};
	const data = r.data;
	const arr: AnyRecord[] = Array.isArray(data)
		? (data as AnyRecord[])
		: Array.isArray((data as AnyRecord)?.fields)
			? ((data as AnyRecord).fields as AnyRecord[])
			: [];
	return arr.map((f) => {
		if ('field' in f) return { name: String(f.field ?? ''), type: String(f.type ?? 'string') };
		return { name: String(f.name ?? ''), type: String(f.type ?? 'string') };
	});
}

/**
 * Builds a Directus v11 item-create/update request body from the app's camelCase field form,
 * passing through fields as-is. Directus item fields here are already snake_case-compatible,
 * so this is a passthrough provided for symmetry and future field mapping.
 */
export function toItemRequestBody(body: AnyRecord): AnyRecord {
	return body;
}

export interface NormalizedItemsList {
	items: AnyRecord[];
	total: number;
}

/**
 * Normalizes an items list (`GET /items/{collection}`) into `{ items, total }`.
 * The demo `api/` reports the total as `meta.totalCount`; real Directus v11 uses `meta.total`.
 * Both already share the `{ data: [...] }` envelope, so only the total key differs.
 */
export function normalizeItemsList(raw: unknown): NormalizedItemsList {
	const r = (raw as AnyRecord) ?? {};
	const items: AnyRecord[] = Array.isArray(r.data)
		? (r.data as AnyRecord[])
		: Array.isArray(r)
			? (r as AnyRecord[])
			: [];
	const meta = (r.meta as AnyRecord) ?? {};
	// Directus: meta.total. Demo api/: meta.totalCount. Some legacy/flat shapes carry a
	// top-level total_count. Fall back to the row count when none is present.
	const total = Number(meta.total ?? meta.totalCount ?? r.total_count ?? items.length);
	return { items, total };
}

/**
 * Normalizes an activity list (`GET /activity`) into the app's `ActivityEntry[]`.
 *
 * The demo `api/` emits `{ id, action, collection, recordId, userEmail, createdAt }` (createdAt
 * is epoch ms). Real Directus' `directus_activity` rows use `{ action, collection, item, user,
 * timestamp }` (timestamp is an ISO string, `user` is a user id, not an email). The normalizer
 * maps `item` → `recordId`, `user` → `userEmail`, and `timestamp` → `createdAt` (epoch ms),
 * passing demo fields through unchanged. Missing optional fields are omitted, so demo rows
 * normalize to themselves.
 */
export function normalizeActivityList(raw: unknown): Array<Record<string, unknown>> {
	const r = raw as AnyRecord | null;
	const arr: AnyRecord[] = Array.isArray(r?.data) ? ((r as AnyRecord).data as AnyRecord[]) : [];
	return arr.map((e) => {
		const out: Record<string, unknown> = {
			id: String(e.id ?? ''),
			action: String(e.action ?? ''),
			userEmail: String(e.userEmail ?? e.user ?? ''),
		};
		if (e.collection != null) out.collection = e.collection;
		const recordId = e.recordId ?? e.item;
		if (recordId != null) out.recordId = recordId;
		const createdAt =
			typeof e.createdAt === 'number' ? e.createdAt : e.timestamp != null ? Date.parse(String(e.timestamp)) : 0;
		out.createdAt = createdAt;
		return out;
	});
}
