// Automated accessibility checks with axe-core against WCAG 2.1 A and AA.
// Fails on serious or critical issues, in both themes and with dialogs open.
const AxeBuilder = require('@axe-core/playwright').default;
const { test, expect, openBoard, openMenuItem, cardByTitle } = require('./fixtures');

async function expectNoSeriousIssues(page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
  expect(serious).toEqual([]);
}

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('taskflow:theme', t), theme);
      await openBoard(page);
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
    });

    test('board', async ({ page }) => {
      await expectNoSeriousIssues(page);
    });

    test('task editor', async ({ page }) => {
      await cardByTitle(page, 'Fix mobile menu focus trap').click();
      await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
      await expectNoSeriousIssues(page);
    });

    test('label manager', async ({ page }) => {
      await openMenuItem(page, 'Manage labels');
      await expect(page.getByRole('dialog', { name: 'Manage labels' })).toBeVisible();
      await expectNoSeriousIssues(page);
    });
  });
}
