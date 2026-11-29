import { test, expect, type Page } from '@playwright/test';

/**
 * End-to-end account creation ("create") through the register UI.
 *
 * Backend preconditions (public registration enabled, public policy permitted to create
 * `directus_users`, seeded demo user) are provisioned once per run by the Playwright
 * global setup in `directus-setup.ts` — no-op when the target is the demo Express API.
 */

// Unique per run so repeated suite runs (and CI retries on a persisted volume) never collide.
const NEW_EMAIL = `e2e-register-${Date.now()}@directus-main.dev`;
const NEW_PASSWORD = 'E2ePassword123';

// Seeded by directus-setup.ts into a real Directus; already exists in the demo backend.
const EXISTING_EMAIL = 'demo@directus-main.dev';

/** Fills the register form and submits it. */
async function submitRegisterForm(page: Page, email: string, password: string) {
	await page.locator('input[type="email"]').fill(email);
	await page.locator('input[autocomplete="given-name"]').fill('E2e');
	await page.locator('input[autocomplete="family-name"]').fill('Register');
	const passwords = page.locator('input[autocomplete="new-password"]');
	await passwords.nth(0).fill(password);
	await passwords.nth(1).fill(password);
	await page.locator('button[type="submit"]').click();
}

test.describe('account creation (register)', () => {
	test('create: registers a new account from the login screen and lands on home', async ({ page }) => {
		await page.goto('#/login');
		await page.getByText('No account? Create one').click();
		await expect(page).toHaveURL('#/register');

		await submitRegisterForm(page, NEW_EMAIL, NEW_PASSWORD);

		// Registration success: session stored, router guard passes, home renders.
		await expect(page).toHaveURL('#/');
		await expect(page.locator('button.logout-btn')).toBeVisible();
	});

	test('create: duplicate email is rejected with the backend error and stays on register', async ({ page }) => {
		await page.goto('#/register');
		// The demo password only matters as form input; the backend rejects on the duplicate email.
		await submitRegisterForm(page, EXISTING_EMAIL, NEW_PASSWORD);

		// Real Directus duplicate: "…has to be unique." (RECORD_NOT_UNIQUE).
		// Demo Express duplicate: "Email already registered." (NOT_FOUND).
		await expect(page.locator('p[role="alert"]')).toContainText(/has to be unique|already registered/i);
		await expect(page).toHaveURL('#/register');
	});
});
