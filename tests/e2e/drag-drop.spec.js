const { test, expect, openBoard, cardByTitle, column, titlesIn, toast, mouseDrag, dropPoint } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('drags a card into another column, before a chosen card, and keeps it after reload', async ({ page }) => {
  await mouseDrag(page, cardByTitle(page, 'Set up analytics'), await dropPoint(page, { before: 'Design pricing section' }));

  const expected = ['Fix mobile menu focus trap', 'Set up analytics', 'Design pricing section'];
  await expect.poll(() => titlesIn(page, 'doing')).toEqual(expected);
  await expect(toast(page)).toHaveText('Moved "Set up analytics" to In progress');
  await expect(page.getByRole('dialog')).toHaveCount(0); // the drop must not open the editor

  await page.reload();
  await expect.poll(() => titlesIn(page, 'doing')).toEqual(expected);
});

// Regression: dropping below the last card of a short column used to land in the
// column the pointer had passed over instead.
test('dropping low down in a short column still lands in that column', async ({ page }) => {
  await mouseDrag(page, cardByTitle(page, 'Write homepage copy'), await dropPoint(page, { status: 'review' }));
  await expect.poll(() => titlesIn(page, 'review')).toEqual(['Compress hero images', 'Write homepage copy']);
  await expect.poll(() => titlesIn(page, 'doing')).not.toContain('Write homepage copy');
});

test('reorders cards within a column', async ({ page }) => {
  await mouseDrag(page, cardByTitle(page, 'Set up analytics'), await dropPoint(page, { before: 'Write homepage copy' }));
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Set up analytics', 'Write homepage copy', 'Collect client logos']);
});

test('shows a lifted card and highlights the target column while dragging', async ({ page }) => {
  await mouseDrag(page, cardByTitle(page, 'Collect client logos'), await dropPoint(page, { status: 'done' }), { release: false });
  await expect(page.locator('.drag-ghost')).toBeVisible();
  await expect(column(page, 'done')).toHaveClass(/is-over/);
  await expect(column(page, 'done').locator('.drop-placeholder')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('.drag-ghost, .drop-placeholder')).toHaveCount(0);
  await expect.poll(() => titlesIn(page, 'done')).toContain('Collect client logos');
});

test('Escape cancels a drag and puts the card back', async ({ page }) => {
  await mouseDrag(page, cardByTitle(page, 'Collect client logos'), await dropPoint(page, { status: 'done' }), { release: false });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(toast(page)).toHaveText('Move cancelled');
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Write homepage copy', 'Collect client logos', 'Set up analytics']);
  await expect(page.locator('.drag-ghost')).toHaveCount(0);
});

test('a plain click still opens the editor', async ({ page }) => {
  await cardByTitle(page, 'Compress hero images').click();
  await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
});
