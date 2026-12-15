// Runs in the "mobile" project (a touch phone with a 412px-wide screen).
const { test, expect, openBoard, cardByTitle, titlesIn, touchDrag } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('fits the screen with no sideways page scroll, and shows touch help', async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.locator('.touch-only')).toBeVisible();
  await expect(page.locator('.pointer-only')).toBeHidden();
});

test('press and hold, then drag, moves a card to another column', async ({ page }) => {
  const { ghostDuringDrag } = await touchDrag(page, 'Write homepage copy', 'doing');
  expect(ghostDuringDrag).toBe(true);
  await expect.poll(() => titlesIn(page, 'doing')).toContain('Write homepage copy');
  await page.reload();
  await expect.poll(() => titlesIn(page, 'doing')).toContain('Write homepage copy');
});

test('a quick swipe is treated as scrolling, not dragging', async ({ page }) => {
  const { ghostDuringDrag } = await touchDrag(page, 'Write homepage copy', 'doing', { moveEarly: true });
  expect(ghostDuringDrag).toBe(false);
  await expect.poll(() => titlesIn(page, 'todo')).toContain('Write homepage copy');
});

test('a tap opens the editor, which fits on screen', async ({ page }) => {
  await cardByTitle(page, 'Write homepage copy').tap();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box.width).toBeLessThanOrEqual(page.viewportSize().width);
});
