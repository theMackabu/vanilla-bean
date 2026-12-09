import { expect, test } from '@playwright/test';

test('navigation preserves mounted layouts and Back restores the previous page', async ({ page }) => {
  await page.goto('/demo/counter');
  await page.getByRole('button', { name: 'count: 0' }).click();
  await expect(page.getByRole('button', { name: 'count: 1' })).toBeVisible();
  const search = page.getByPlaceholder('search...');
  await search.fill('kept across navigation');
  const nav = await page.locator('section nav').elementHandle();
  await page.getByRole('link', { name: 'list', exact: true }).click();
  await expect(page.getByRole('button', { name: 'add' })).toBeVisible();
  expect(await nav.evaluate(el => el.isConnected)).toBe(true);
  await expect(search).toHaveValue('kept across navigation');
  await page.goBack();
  await expect(page.getByRole('button', { name: 'count: 0' })).toBeVisible();
});

test('a server-rendered list hydrates, adds and removes keyed rows', async ({ page }) => {
  await page.goto('/demo/list');
  const rows = page.locator('main ul li');
  await expect(rows).toHaveCount(3);
  const beta = await rows.nth(1).elementHandle();
  await page.getByRole('button', { name: 'add', exact: true }).click();
  await expect(rows.last()).toContainText('item-4');
  await page.getByRole('button', { name: 'remove first' }).click();
  await expect(rows).toHaveCount(3);
  expect(await rows.first().evaluate((el, original) => el === original, beta)).toBe(true);
});

test('enhanced form submission updates the server-rendered guestbook', async ({ page }) => {
  await page.goto('/demo/form');
  const text = 'browser regression ' + crypto.randomUUID();
  await page.locator('input[name="text"]').fill(text);
  await page.getByRole('button', { name: 'post' }).click();
  await expect(page.locator('main li').filter({ hasText: text })).toHaveCount(1);
  await expect(page.locator('input[name="text"]')).toBeEmpty();
});

test('login and logout apply cookies across middleware redirects', async ({ page }) => {
  await page.goto('/demo/dashboard');
  await page.getByRole('button', { name: 'log in as ada' }).click();
  await expect(page.getByText('logged in as ada')).toBeVisible();
  await page.getByRole('link', { name: 'dashboard', exact: true }).click();
  await expect(page.getByText(/secret content/)).toContainText('ada');
  await page.getByRole('link', { name: 'auth', exact: true }).click();
  await page.getByRole('button', { name: 'log out' }).click();
  await expect(page.getByRole('button', { name: 'log in as ada' })).toBeVisible();
});

test('the WebSocket route sends a greeting and echoes a message', async ({ page }) => {
  await page.goto('/demo/ws');
  await expect(page.locator('main li').first()).toHaveText('connected');
  await page.getByPlaceholder('say something…').fill('hello');
  await page.getByRole('button', { name: 'send' }).click();
  await expect(page.locator('main li').last()).toHaveText('echo: hello');
});
