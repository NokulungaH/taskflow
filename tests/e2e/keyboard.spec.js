const { test, expect, openBoard, cardByTitle, titlesIn, toast } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('Shift + Left/Right moves a card between columns and keeps focus on it', async ({ page }) => {
  await cardByTitle(page, 'Set up analytics').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => titlesIn(page, 'doing')).toEqual(['Fix mobile menu focus trap', 'Design pricing section', 'Set up analytics']);
  await expect(toast(page)).toHaveText('Moved "Set up analytics" to In progress');
  await expect(cardByTitle(page, 'Set up analytics')).toBeFocused();

  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft'); // already in the first column: nothing happens
  await expect.poll(() => titlesIn(page, 'todo')).toContain('Set up analytics');
  await expect(cardByTitle(page, 'Set up analytics')).toBeFocused();
});

test('Shift + Up/Down reorders within a column', async ({ page }) => {
  await cardByTitle(page, 'Set up analytics').focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Write homepage copy', 'Set up analytics', 'Collect client logos']);
  await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Set up analytics', 'Write homepage copy', 'Collect client logos']);
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Write homepage copy', 'Set up analytics', 'Collect client logos']);
  await expect(cardByTitle(page, 'Set up analytics')).toBeFocused();
});

test('Enter opens the editor and Escape returns focus to the card', async ({ page }) => {
  await cardByTitle(page, 'Compress hero images').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await expect(dialog.getByLabel('Title')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(cardByTitle(page, 'Compress hero images')).toBeFocused();
});

test('Delete removes the focused card', async ({ page }) => {
  await cardByTitle(page, 'Agree on sitemap').focus();
  await page.keyboard.press('Delete');
  await expect(cardByTitle(page, 'Agree on sitemap')).toHaveCount(0);
  await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
});

test('focus stays on the board after deleting cards', async ({ page }) => {
  await cardByTitle(page, 'Collect client logos').focus();
  await page.keyboard.press('Delete');
  await expect(cardByTitle(page, 'Set up analytics')).toBeFocused(); // next card
  await page.keyboard.press('Delete');
  await expect(cardByTitle(page, 'Write homepage copy')).toBeFocused(); // no next card: previous one
  await page.keyboard.press('Delete');
  await expect(page.getByRole('button', { name: 'Add task to To do' })).toBeFocused(); // empty column
});

test('every card can be reached with Tab', async ({ page }) => {
  await page.getByRole('button', { name: 'Add task to To do' }).focus();
  await page.keyboard.press('Tab');
  await expect(cardByTitle(page, 'Write homepage copy')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(cardByTitle(page, 'Collect client logos')).toBeFocused();
});
