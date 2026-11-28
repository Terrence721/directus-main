import { InvalidCredentialsError } from '@directus/errors';
import type { CurrentUser, Session } from '@directus/stores';
import { normalizeCurrentUser, normalizeSession } from './apiCompat.js';

export interface RegisterData {
	email: string;
	password: string;
	firstName?: string;
	lastName?: string;
}

const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8055';

/**
 * Registers a new account via api/ in dev mode, or simulates registration on GitHub Pages. When
 * VITE_API_BASE_URL is configured, the real registration endpoint is used against that backend.
 */
export async function register(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	if (import.meta.env.MODE === 'development' || import.meta.env.VITE_API_BASE_URL) {
		return registerReal(data);
	}
	return registerSimulated(data);
}

/**
 * Dispatches to the right register implementation based on the target backend:
 * - Real Directus (VITE_API_BASE_URL set): `POST /auth/register` + a follow-up `GET /users/me`.
 * - Demo api/ (no VITE_API_BASE_URL): `POST /users`, which returns the token and user in one shot.
 */
async function registerReal(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	if (import.meta.env.VITE_API_BASE_URL) {
		return registerDirectus(data);
	}
	return registerDemo(data);
}

/** Demo api/ registration: `POST /users` returns `{ accessToken, expiresAt, user }` in one body. */
async function registerDemo(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	const response = await fetch(`${API_URL}/users`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(data),
	});

	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
		if (body.code === 'NOT_FOUND') {
			throw new Error(body.message ?? 'Email already registered.');
		}
		throw new InvalidCredentialsError();
	}

	const result = (await response.json()) as Record<string, unknown>;
	const session = normalizeSession(result);
	const user = normalizeCurrentUser(result);
	return { session, user };
}

/**
 * Real Directus registration: `POST /auth/register` returns a token (nested, snake_case) but not
 * the user object, so we fetch it separately from `GET /users/me` with the new access token.
 */
async function registerDirectus(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	const response = await fetch(`${API_URL}/auth/register`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ data }),
	});

	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
		if (body.code === 'UNIQUE_CONFLICT' || body.code === 'FORBIDDEN') {
			throw new Error(body.message ?? 'Email already registered.');
		}
		throw new InvalidCredentialsError();
	}

	const result = (await response.json()) as Record<string, unknown>;
	const session = normalizeSession(result);

	const meRes = await fetch(`${API_URL}/users/me`, {
		headers: { Authorization: `Bearer ${session.accessToken}` },
	});

	let user: CurrentUser;
	if (meRes.ok) {
		const me = await meRes.json();
		user = normalizeCurrentUser(me);
	} else {
		user = normalizeCurrentUser({
			user: data.email
				? { id: '', email: data.email, firstName: data.firstName, lastName: data.lastName, avatarUrl: null }
				: {},
		});
	}

	return { session, user };
}

function registerSimulated(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve({
				session: { accessToken: `demo-${Date.now()}`, expiresAt: Date.now() + 60 * 60 * 1000 },
				user: {
					id: `user-${Date.now()}`,
					email: data.email,
					firstName: data.firstName ?? null,
					lastName: data.lastName ?? null,
					avatarUrl: null,
				},
			});
		}, 400);
	});
}
