const { test, expect, openBoard } = require('./fixtures');

const LIGHT_BG = 'rgb(243, 242, 238)';
const DARK_BG = 'rgb(20, 21, 28)';
const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const html = (page) => page.locator('html');

test('cycles System → Light → Dark and remembers the choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openBoard(page);
  const button = page.locator('#theme-btn');
  await expect(button).toHaveAccessibleName('Theme: System. Switch to light');

  await button.click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await button.click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(button).toHaveAccessibleName('Theme: Dark. Switch to system');
  expect(await bodyBg(page)).toBe(DARK_BG);

  await page.reload();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBg(page)).toBe(DARK_BG);
});

test('System follows the device setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openBoard(page);
  await expect(html(page)).toHaveAttribute('data-theme', 'system');
  await expect.poll(() => bodyBg(page)).toBe(DARK_BG);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => bodyBg(page)).toBe(LIGHT_BG);
});

test('a forced Light theme ignores a dark device setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('taskflow:theme', 'light'));
  await openBoard(page);
  expect(await bodyBg(page)).toBe(LIGHT_BG);
});

test('the saved theme is applied before the app script runs (no flash)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('taskflow:theme', 'dark'));
  await page.route('**/js/app.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.goto('./');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBg(page)).toBe(DARK_BG);
});
