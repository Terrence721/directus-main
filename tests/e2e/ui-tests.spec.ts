import { test, expect } from '@playwright/test';

test('smoke: app loads with hash routing', async ({ page }) => {
	// Navigate to hash route
	await page.goto('#/login');

	// Verify Directus title
	await expect(page).toHaveTitle('Directus');

	// Verify login form exists
	await expect(page.locator('form')).toBeVisible();
});

test('auth: login with simulated credentials', async ({ page }) => {
	// Login using demo credentials that work with simulated flow
	await page.goto('#/login');

	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');

	await page.locator('button[type="submit"]').click();

	// Verify we're redirected to home (hash route) - note the hash routing
	// After simulated login, router guard redirects to home
	await expect(page).toHaveURL('#/');
});

test('auth: logout clears session and redirects', async ({ page }) => {
	// First log in
	await page.goto('#/login');
	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL('#/');

	// Log out from home
	await page.goto('#/');
	await page.locator('button.logout-btn:has-text("Log out")').click();

	// Verify redirected to login
	await expect(page).toHaveURL('#/login');
});

test('auth: login page prevents redirect loop when logged in', async ({ page }) => {
	// Log in first
	await page.goto('#/login');
	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL('#/');

	// Then navigate to login page again
	await page.goto('#/login');

	// Verify we're redirected back to home (router guard)
	await expect(page).toHaveURL('#/');
});

test('collection: browse items list', async ({ page }) => {
	// Log in first
	await page.goto('#/login');
	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL('#/');

	// Navigate to items (using hash route - module is /items)
	await page.goto('#/items');

	// Verify items list loads
	await expect(page.locator('.items-view')).toBeVisible();
});

test('router: navigation guard redirects unauthenticated users to login', async ({ page }) => {
	// Clear any stored session, then load a protected route in a fresh app boot.
	// Clearing localStorage alone is not enough: the in-memory Pinia auth store
	// survives same-document navigation, so we must reload to start a clean session.
	await page.goto('#/login');
	await page.evaluate(() => {
		localStorage.removeItem('directus_access_token');
		localStorage.removeItem('directus_expires_at');
		localStorage.removeItem('directus_refresh_token');
	});

	// Hard-load the protected home route with no session present
	await page.goto('#/');
	await page.reload();

	// The requiresAuth guard should bounce us to the login page with reason param
	await expect(page).toHaveURL('#/login?reason=session_expired');
});

test('page: login component rendering', async ({ page }) => {
	// Navigate to login hash route
	await page.goto('#/login');

	// Verify form exists
	await expect(page.locator('form')).toBeVisible();

	// Verify email field
	await expect(page.locator('input[type="email"]')).toBeVisible();

	// Verify password field
	await expect(page.locator('input[type="password"]')).toBeVisible();

	// Verify submit button
	await expect(page.locator('button[type="submit"]')).toBeVisible();
});

test('page: register component rendering', async ({ page }) => {
	// Navigate to register hash route
	await page.goto('#/register');

	// Verify form exists
	await expect(page.locator('form')).toBeVisible();

	// Verify submit button
	await expect(page.locator('button[type="submit"]')).toBeVisible();
});

test('router: navigation guard prevents logged in users from accessing login', async ({ page }) => {
	// Log in first
	await page.goto('#/login');
	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL('#/');

	// Try to navigate to login page again
	await page.goto('#/login');

	// Verify redirect to home
	await expect(page).toHaveURL('#/');
});

test('page: login form shows error and stays on failed login', async ({ page }) => {
	// Navigate to login
	await page.goto('#/login');

	// Fill in invalid credentials to trigger error path
	await page.locator('input[type="email"]').fill('wrong@example.com');
	await page.locator('input[type="password"]').fill('wrongpassword');

	// Submit form
	const button = page.locator('button[type="submit"]');
	await button.click();

	// Verify error message appears
	await expect(page.locator('p[role="alert"]')).toContainText(/invalid user credentials/i);

	// Verify we stay on login page (no redirect on failure)
	await expect(page).toHaveURL('#/login');
});

test('page: home component shows logout button', async ({ page }) => {
	// Log in first
	await page.goto('#/login');
	await page.locator('input[type="email"]').fill('demo@directus-main.dev');
	await page.locator('input[type="password"]').fill('demo1234');
	await page.locator('button[type="submit"]').click();
	await expect(page).toHaveURL('#/');

	// Verify logout button exists (specific to sidebar)
	await expect(page.locator('button.logout-btn:has-text("Log out")')).toBeVisible();
});
