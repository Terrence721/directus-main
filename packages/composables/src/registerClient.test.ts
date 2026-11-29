import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { InvalidCredentialsError } from '@directus/errors';
import { register, registerDirectus, RegistrationError } from './registerClient';

describe('registerClient', () => {
	// Mock environment variables
	const env = (import.meta as ImportMeta & { env: Record<string, string> }).env;
	const originalEnv = { ...env };

	beforeEach(() => {
		vi.clearAllMocks();
		vi.stubEnv('MODE', 'development');
	});

	afterEach(() => {
		vi.restoreAllMocks();
		for (const key in env) {
			delete env[key];
		}
		for (const key in originalEnv) {
			env[key] = originalEnv[key];
		}
	});

	describe('register', () => {
		it('calls registerReal in development mode', async () => {
			vi.stubEnv('MODE', 'development');

			const fetchMock = vi.fn().mockResolvedValue({
				ok: true,
				json: async () => ({
					accessToken: 'test-token',
					expiresAt: Date.now() + 3600000,
					user: {
						id: 'user-1',
						email: 'test@example.com',
						firstName: 'Test',
						lastName: 'User',
						avatarUrl: null,
					},
				}),
			});
			vi.stubGlobal('fetch', fetchMock);

			const result = await register({
				email: 'test@example.com',
				password: 'password123',
				firstName: 'Test',
				lastName: 'User',
			});

			expect(fetchMock).toHaveBeenCalledOnce();
			expect(fetchMock).toHaveBeenCalledWith('http://localhost:8055/users', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					email: 'test@example.com',
					password: 'password123',
					firstName: 'Test',
					lastName: 'User',
				}),
			});
			expect(result.session.accessToken).toBe('test-token');
			expect(result.user.email).toBe('test@example.com');
			expect(result.user.firstName).toBe('Test');
			expect(result.user.lastName).toBe('User');
		});

		it('calls registerSimulated in production mode', async () => {
			vi.stubEnv('MODE', 'production');

			const result = await register({
				email: 'test@example.com',
				password: 'password123',
				firstName: 'Test',
				lastName: 'User',
			});

			expect(result.session.accessToken).toMatch(/^demo-\d+$/);
			expect(result.session.expiresAt).toBeGreaterThan(Date.now());
			expect(result.user.email).toBe('test@example.com');
			expect(result.user.firstName).toBe('Test');
			expect(result.user.lastName).toBe('User');
			expect(result.user.id).toMatch(/^user-\d+$/);
			expect(result.user.avatarUrl).toBeNull();
		});

		it('throws on email already registered (NOT_FOUND)', async () => {
			vi.stubEnv('MODE', 'development');

			const fetchMock = vi.fn().mockResolvedValue({
				ok: false,
				json: async () => ({ code: 'NOT_FOUND', message: 'Email already registered.' }),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(
				register({
					email: 'existing@example.com',
					password: 'password123',
				}),
			).rejects.toThrow('Email already registered.');
		});

		it('throws InvalidCredentialsError on other API errors', async () => {
			vi.stubEnv('MODE', 'development');

			const fetchMock = vi.fn().mockResolvedValue({
				ok: false,
				json: async () => ({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' }),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(
				register({
					email: 'test@example.com',
					password: 'wrong',
				}),
			).rejects.toThrow('Invalid user credentials.');
		});

		it('handles missing error message gracefully', async () => {
			vi.stubEnv('MODE', 'development');

			const fetchMock = vi.fn().mockResolvedValue({
				ok: false,
				json: async () => ({}),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(
				register({
					email: 'test@example.com',
					password: 'password123',
				}),
			).rejects.toThrow('Invalid user credentials.');
		});

		it('handles optional firstName and lastName', async () => {
			vi.stubEnv('MODE', 'development');

			const fetchMock = vi.fn().mockResolvedValue({
				ok: true,
				json: async () => ({
					accessToken: 'test-token',
					expiresAt: Date.now() + 3600000,
					user: {
						id: 'user-1',
						email: 'test@example.com',
						firstName: null,
						lastName: null,
						avatarUrl: null,
					},
				}),
			});
			vi.stubGlobal('fetch', fetchMock);

			const result = await register({
				email: 'test@example.com',
				password: 'password123',
			});

			expect(result.user.firstName).toBeNull();
			expect(result.user.lastName).toBeNull();
		});
	});

	describe('registerSimulated', () => {
		it('resolves with demo session and user', async () => {
			vi.stubEnv('MODE', 'production');

			const result = await register({
				email: 'demo@example.com',
				password: 'password123',
			});

			expect(result.session.accessToken).toMatch(/^demo-\d+$/);
			expect(result.session.expiresAt).toBeGreaterThan(Date.now());
			expect(result.user.email).toBe('demo@example.com');
			expect(result.user.id).toMatch(/^user-\d+$/);
		});
	});

	describe('registerDirectus', () => {
		// `register()` only routes here when VITE_API_BASE_URL is set, which the hermetic unit
		// environment pins to empty — so the Directus path is driven directly. API_URL falls
		// back to http://localhost:8055 in that env; the exact host is irrelevant since fetch
		// is mocked, but assertions below pin the expected URL shape.

		it('creates the user via POST /users (snake_case fields) then mints a session via POST /auth/login', async () => {
			const now = Date.now();
			const fetchMock = vi
				.fn()
				.mockResolvedValueOnce({
					ok: true,
					status: 200,
					json: async () => ({
						data: {
							id: 'usr-1',
							email: 'new@example.com',
							first_name: 'New',
							last_name: 'Person',
						},
					}),
				})
				.mockResolvedValueOnce({
					ok: true,
					status: 200,
					json: async () => ({
						data: { access_token: 'dx-token', refresh_token: 'dx-refresh', expires: 900_000 },
					}),
				});
			vi.stubGlobal('fetch', fetchMock);

			const result = await registerDirectus({
				email: 'new@example.com',
				password: 'secret123',
				firstName: 'New',
				lastName: 'Person',
			});

			expect(fetchMock).toHaveBeenCalledTimes(2);
			// Create call: snake_case fields, camelCase demo body is not what Directus expects.
			expect(fetchMock.mock.calls[0]).toEqual([
				'http://localhost:8055/users',
				expect.objectContaining({
					method: 'POST',
					body: JSON.stringify({
						email: 'new@example.com',
						password: 'secret123',
						first_name: 'New',
						last_name: 'Person',
					}),
				}),
			]);
			// Login call: credentials only.
			expect(fetchMock.mock.calls[1]).toEqual([
				'http://localhost:8055/auth/login',
				expect.objectContaining({
					method: 'POST',
					body: JSON.stringify({ email: 'new@example.com', password: 'secret123' }),
				}),
			]);

			// Directus envelope: { data: { access_token, refresh_token, expires } }.
			expect(result.session.accessToken).toBe('dx-token');
			expect(result.session.expiresAt).toBeGreaterThan(now + 800_000);
			// Directus user shape: { data: { id, email, first_name, last_name } }.
			expect(result.user.id).toBe('usr-1');
			expect(result.user.email).toBe('new@example.com');
			expect(result.user.firstName).toBe('New');
			expect(result.user.lastName).toBe('Person');
			// Refresh token persisted for refreshSession() on hard reloads.
			expect(localStorage.getItem('directus_refresh_token')).toBe('dx-refresh');
		});

		it('falls back to the form data when the create call answers 204 No Content', async () => {
			const fetchMock = vi
				.fn()
				.mockResolvedValueOnce({
					ok: true,
					status: 204,
					json: async () => {
						throw new Error('No content');
					},
				})
				.mockResolvedValueOnce({
					ok: true,
					status: 200,
					json: async () => ({ data: { access_token: 'dx-token', refresh_token: 'r', expires: 900_000 } }),
				});
			vi.stubGlobal('fetch', fetchMock);

			const result = await registerDirectus({
				email: 'nocontent@example.com',
				password: 'secret123',
				firstName: 'No',
				lastName: 'Content',
			});

			expect(result.session.accessToken).toBe('dx-token');
			// 204 means nothing to read back; the user record comes from what was submitted.
			expect(result.user.email).toBe('nocontent@example.com');
			expect(result.user.firstName).toBe('No');
			expect(result.user.lastName).toBe('Content');
		});

		it('throws RegistrationError with the backend message on a duplicate email (RECORD_NOT_UNIQUE)', async () => {
			const fetchMock = vi.fn().mockResolvedValueOnce({
				ok: false,
				status: 400,
				json: async () => ({
					errors: [
						{
							message:
								'Value "demo@directus-main.dev" for field "email" in collection "directus_users" has to be unique.',
							extensions: { code: 'RECORD_NOT_UNIQUE' },
						},
					],
				}),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(registerDirectus({ email: 'demo@directus-main.dev', password: 'secret123' })).rejects.toThrow(
				RegistrationError,
			);
			// Only the create call happens; the login step is never reached.
			expect(fetchMock).toHaveBeenCalledTimes(1);
		});

		it('throws RegistrationError on the flat demo NOT_FOUND duplicate shape', async () => {
			const fetchMock = vi.fn().mockResolvedValueOnce({
				ok: false,
				status: 404,
				json: async () => ({ code: 'NOT_FOUND', message: 'Email already registered.' }),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(registerDirectus({ email: 'x@example.com', password: 'secret123' })).rejects.toThrow(
				'Email already registered.',
			);
		});

		it('throws InvalidCredentialsError for non-duplicate create failures', async () => {
			const fetchMock = vi.fn().mockResolvedValueOnce({
				ok: false,
				status: 403,
				json: async () => ({
					errors: [
						{
							message: 'You don\'t have permission to access collection "directus_users".',
							extensions: { code: 'FORBIDDEN' },
						},
					],
				}),
			});
			vi.stubGlobal('fetch', fetchMock);

			await expect(registerDirectus({ email: 'x@example.com', password: 'secret123' })).rejects.toThrow(
				InvalidCredentialsError,
			);
		});

		it('throws InvalidCredentialsError when the follow-up login fails', async () => {
			const fetchMock = vi
				.fn()
				.mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ data: { id: 'usr-2' } }) })
				.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });
			vi.stubGlobal('fetch', fetchMock);

			await expect(registerDirectus({ email: 'loginfail@example.com', password: 'secret123' })).rejects.toThrow(
				InvalidCredentialsError,
			);
		});
	});
});
