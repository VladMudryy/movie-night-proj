import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://image.tmdb.org/**', (route) => route.abort());
});

test('register → search → add → toggle watched', async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;

  await page.goto('/register');
  await page.getByLabel('Your name').fill('E2E Tester');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('correct horse battery');
  await page.waitForTimeout(2100);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My watchlist' })).toBeVisible();

  const sidebar = page.getByRole('navigation', { name: 'Your lists' });
  await sidebar.getByRole('link', { name: 'Search movies' }).click();
  await page.getByLabel('Movie title').fill('Interstellar');
  const result = page.getByRole('article').filter({ hasText: 'Interstellar' });
  await result.getByRole('button', { name: 'Add Interstellar to My watchlist' }).click();
  await expect(result.getByText('In My watchlist')).toBeVisible();

  await sidebar.getByRole('link', { name: /My watchlist/ }).click();
  const toggle = page.getByRole('button', { name: 'Interstellar watched' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(page.getByRole('button', { name: 'Interstellar watched' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
