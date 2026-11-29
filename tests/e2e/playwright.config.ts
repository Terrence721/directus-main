import { defineConfig, devices } from '@playwright/test';

const env =
	(globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

export default defineConfig({
	// Idempotently provision the Directus backend (public registration, public
	// policy permission, seeded demo user) before the suite runs. No-ops when
	// the target is the demo Express API (no admin user).
	globalSetup: './directus-setup.ts',
	// Playwright will automatically pick up .env files in the project root.
	// Ensure DX_EMAIL and DX_PASSWORD are set in the environment when running tests.
	// Retry on flaky tests.
	retries: 1,
	use: {
		// Base URL for the app under test (Vite dev server).
		baseURL: 'http://localhost:5173',
		// Headless mode is default; set to false for debugging.
		headless: true,
		// Timeout for page actions.
		actionTimeout: 30000,
	},
	// Projects allow parallelism and multiple environments.
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
		},
	],
	// Auto-start the Vite dev server so tests run without a separate terminal.
	webServer: {
		command: 'yarn --cwd ../../app dev',
		url: 'http://localhost:5173',
		reuseExistingServer: !env.CI,
		// Pass the API base URL to the Vite dev server.
		env: {
			VITE_API_BASE_URL: env.DX_API_BASE_URL || 'http://localhost:8056',
		},
	},
});
