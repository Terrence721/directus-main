import { test, expect } from '@playwright/test';

test('smoke: login page loads and shows login form', async ({ page }) => {
	// Navigate to the hash-routed login page
	await page.goto('#/login');

	// Verify the page loads (title is "Directus" from index.html)
	await expect(page).toHaveTitle('Directus');

	// Verify the login form exists
	await expect(page.locator('form')).toBeVisible();

	// Verify email and password fields exist
	await expect(page.locator('input[type="email"]')).toBeVisible();
	await expect(page.locator('input[type="password"]')).toBeVisible();

	// Verify the submit button exists
	await expect(page.locator('button[type="submit"]')).toBeVisible();
});
