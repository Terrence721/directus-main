import { DirectusError, InvalidCredentialsError } from '@directus/errors';
import type { CurrentUser, Session } from '@directus/stores';
import { extractRefreshToken, normalizeCurrentUser, normalizeSession } from './apiCompat.js';
import { storeRefreshToken } from './authClient.js';

export interface RegisterData {
	email: string;
	password: string;
	firstName?: string;
	lastName?: string;
}

/** Thrown for registration failures with a user-facing message (e.g. duplicate email). */
export class RegistrationError extends DirectusError<void> {
	readonly code = 'REGISTRATION_FAILED';
	readonly status = 400;

	constructor(message: string) {
		super(message, undefined);
	}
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
 * - Real Directus (VITE_API_BASE_URL set): `POST /users` (public registration) + `POST /auth/login`.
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
			throw new RegistrationError(body.message ?? 'Email already registered.');
		}
		throw new InvalidCredentialsError();
	}

	const result = (await response.json()) as Record<string, unknown>;
	const session = normalizeSession(result);
	const user = normalizeCurrentUser(result);
	return { session, user };
}

/**
 * Real Directus registration.
 *
 * Directus has no `/auth/register` route; public account creation is `POST /users` (gated on
 * `public_registration` + the public role's create permission on `directus_users`), which only
 * returns the created user, not a token. So we create the user, then mint a session with
 * `POST /auth/login` using the new credentials.
 *
 * Exported for testing: `register()` only routes here when `VITE_API_BASE_URL` is set, which
 * the hermetic unit environment pins to empty — so the Directus path is driven directly.
 */
export async function registerDirectus(data: RegisterData): Promise<{ session: Session; user: CurrentUser }> {
	// 1. Create the account. Public registration writes `first_name`/`last_name` on `directus_users`.
	const createRes = await fetch(`${API_URL}/users`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			email: data.email,
			password: data.password,
			first_name: data.firstName,
			last_name: data.lastName,
		}),
	});

	if (!createRes.ok) {
		const body = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;
		// Real Directus wraps errors as `{ errors: [{ message, extensions: { code } }] }`;
		// the demo Express api/ replies flat as `{ code, message }`. Read whichever is present.
		const errors = body.errors as Array<{ message?: string; extensions?: { code?: string } }> | undefined;
		const code = errors?.[0]?.extensions?.code ?? (body.code as string | undefined);
		const message = errors?.[0]?.message ?? (body.message as string | undefined);
		// Directus duplicate: RECORD_NOT_UNIQUE ("…has to be unique"); demo duplicate: NOT_FOUND ("Email already registered.").
		// RegistrationError is a DirectusError, so RegisterForm surfaces the backend's real message.
		if (
			code === 'RECORD_NOT_UNIQUE' ||
			code === 'UNIQUE_CONFLICT' ||
			(code === 'NOT_FOUND' && /already/i.test(message ?? '')) ||
			/already|has to be unique/i.test(message ?? '')
		) {
			throw new RegistrationError(message ?? 'Email already registered.');
		}
		throw new InvalidCredentialsError();
	}

	// 2. Mint a session with the new credentials.
	const loginRes = await fetch(`${API_URL}/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ email: data.email, password: data.password }),
	});

	if (!loginRes.ok) {
		throw new InvalidCredentialsError();
	}

	const loginBody = (await loginRes.json()) as Record<string, unknown>;
	const session = normalizeSession(loginBody);
	// Persist the refresh token so refreshSession() can use it on hard reloads.
	storeRefreshToken(extractRefreshToken(loginBody));

	const createBody = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;
	const user = normalizeCurrentUser(createBody);
	// A successful user create is answered 204 No Content, so there is often no user body to
	// read; fall back to the form data the user just entered so the caller gets a real record.
	const filledUser: CurrentUser = user.email
		? user
		: {
				id: '',
				email: data.email,
				firstName: data.firstName ?? null,
				lastName: data.lastName ?? null,
				avatarUrl: null,
			};

	return { session, user: filledUser };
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
