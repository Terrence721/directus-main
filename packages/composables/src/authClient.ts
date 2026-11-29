import { InvalidCredentialsError } from '@directus/errors';
import type { Session } from '@directus/stores';
import { extractRefreshToken, normalizeSession } from './apiCompat.js';

/** Login credentials for the auth client */
export interface LoginCredentials {
	email: string;
	password: string;
}

const DEMO_EMAIL = 'demo@directus-main.dev';
const DEMO_PASSWORD = 'demo1234';

/** Derives the API base URL from the env var or local dev default. */
const API_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8055';

/** Storage keys for persisting the session across hard refreshes */
const ACCESS_TOKEN_KEY = 'directus_access_token';
const EXPIRES_AT_KEY = 'directus_expires_at';
const REFRESH_TOKEN_KEY = 'directus_refresh_token';

/**
 * Retrieves a stored session from localStorage, if any.
 * On hard refresh, the app can restore the session without re-prompting for credentials.
 */
export function getStoredSession(): Session | null {
	if (typeof window === 'undefined') return null;
	const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);
	const expiresAt = localStorage.getItem(EXPIRES_AT_KEY);
	if (!accessToken || !expiresAt) return null;
	return { accessToken, expiresAt: Number(expiresAt) };
}

/** Returns the stored Directus refresh token, if any. */
function getRefreshToken(): string | null {
	if (typeof window === 'undefined') return null;
	return localStorage.getItem(REFRESH_TOKEN_KEY);
}

/**
 * Stores session tokens in localStorage so they survive hard refreshes.
 */
export function storeSession(session: Session) {
	if (typeof window === 'undefined') return;
	localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
	localStorage.setItem(EXPIRES_AT_KEY, session.expiresAt.toString());
}

/** Persists (or clears, when null) the Directus refresh token. */
export function storeRefreshToken(refreshToken: string | null) {
	if (typeof window === 'undefined') return;
	if (refreshToken) {
		localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
	} else {
		localStorage.removeItem(REFRESH_TOKEN_KEY);
	}
}

/**
 * Removes stored session tokens (e.g. on logout).
 */
export function clearStoredSession() {
	if (typeof window === 'undefined') return;
	localStorage.removeItem(ACCESS_TOKEN_KEY);
	localStorage.removeItem(EXPIRES_AT_KEY);
	localStorage.removeItem(REFRESH_TOKEN_KEY);
}

/**
 * Refreshes the access token when the stored session is near or past expiry.
 *
 * - Against a real Directus backend (`VITE_API_BASE_URL` set): uses the stored
 *   refresh token via `POST /auth/refresh`. Returns null if the refresh fails,
 *   which the app treats as a logout.
 * - In demo / no-backend mode: re-authenticates via `login()` with the demo account.
 */
export async function refreshSession(): Promise<Session | null> {
	const stored = getStoredSession();
	if (stored && Date.now() < stored.expiresAt - 5 * 60 * 1000) {
		// Still valid with a 5-minute buffer — nothing to do.
		return stored;
	}

	if (import.meta.env.VITE_API_BASE_URL) {
		const refreshToken = getRefreshToken();
		if (refreshToken) {
			const refreshed = await refreshWithToken(refreshToken);
			if (refreshed) return refreshed;
		}
		return null;
	}

	try {
		return await login({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
	} catch {
		return null;
	}
}

async function refreshWithToken(refreshToken: string): Promise<Session | null> {
	const response = await fetch(`${API_URL}/auth/refresh`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ refresh_token: refreshToken }),
	});

	if (!response.ok) {
		return null;
	}

	const raw = await response.json();
	const session = normalizeSession(raw);
	storeSession(session);
	storeRefreshToken(extractRefreshToken(raw));
	return session;
}

/**
 * Calls the real api/ server in local dev only (checked via MODE, not DEV - Vitest's test runs
 * also report DEV: true, which would otherwise send every test down this path). api/ isn't
 * deployed anywhere public yet, so the deployed GitHub Pages app keeps using loginSimulated.
 */
export async function login(credentials: LoginCredentials): Promise<Session> {
	if (import.meta.env.MODE === 'development') {
		return loginReal(credentials);
	}
	if (import.meta.env.VITE_API_BASE_URL) {
		return loginReal(credentials);
	}
	return loginSimulated(credentials);
}

async function loginReal(credentials: LoginCredentials): Promise<Session> {
	const response = await fetch(`${API_URL}/auth/login`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(credentials),
	});

	if (!response.ok) {
		throw new InvalidCredentialsError();
	}

	const raw = await response.json();
	const session = normalizeSession(raw);
	storeSession(session);
	storeRefreshToken(extractRefreshToken(raw));
	return session;
}

/**
 * Stand-in for a real HTTP client, used wherever api/ isn't reachable - the deployed GitHub Pages
 * app has no backend to call. Simulates network latency and accepts only one known demo account,
 * so a real visitor to the deployed app can exercise both LoginForm's success and error paths,
 * not just its unit tests.
 */
async function loginSimulated(credentials: LoginCredentials): Promise<Session> {
	await new Promise((resolve) => setTimeout(resolve, 400));

	if (credentials.email !== DEMO_EMAIL || credentials.password !== DEMO_PASSWORD) {
		throw new InvalidCredentialsError();
	}

	const session: Session = {
		accessToken: `demo-${Date.now()}`,
		expiresAt: Date.now() + 60 * 60 * 1000,
	};
	storeSession(session);
	storeRefreshToken(null);
	return session;
}
