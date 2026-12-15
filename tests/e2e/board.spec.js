const { test, expect, openBoard, cardByTitle, titlesIn, toast } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('shows the sample project with four columns and its stats', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Website relaunch (sample)');
  await expect(page.locator('.column h2')).toHaveText([/^To do/, /^In progress/, /^Review/, /^Done/]);
  await expect(page.locator('#stat-total')).toHaveText('8');
  await expect(page.locator('#stat-done')).toHaveText('25%');
  await expect(page.locator('#stat-overdue')).toHaveText('1');
  await expect(page.locator('#stat-week')).toHaveText('3');
});

test('deadline badges are relative to today', async ({ page }) => {
  await expect(cardByTitle(page, 'Fix mobile menu focus trap').locator('.due-overdue')).toHaveText('Overdue 1d');
  await expect(cardByTitle(page, 'Compress hero images').locator('.due-today')).toHaveText('Due today');
  await expect(cardByTitle(page, 'Design pricing section').locator('.due-soon')).toHaveText('Tomorrow');
  await expect(cardByTitle(page, 'Write homepage copy').locator('.due-soon')).toHaveText('In 3d');
  await expect(cardByTitle(page, 'Choose colour palette').locator('.due-done')).toBeVisible();
});

test('creates a task from a column', async ({ page }) => {
  await page.getByRole('button', { name: 'Add task to Review' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await expect(dialog.getByLabel('Status')).toHaveValue('review');
  await dialog.getByLabel('Title').fill('Write release notes');
  await dialog.getByLabel('Priority').selectOption('high');
  await dialog.getByLabel('Assignee').fill('Lindiwe');
  await dialog.getByLabel('Due date').fill('2026-03-12');
  await dialog.getByRole('button', { name: 'Save task' }).click();

  await expect(dialog).toBeHidden();
  await expect(cardByTitle(page, 'Write release notes'))
    .toHaveAttribute('aria-label', 'Write release notes, High priority, due in 2 days, assigned to Lindiwe');
  await expect.poll(() => titlesIn(page, 'review')).toEqual(['Compress hero images', 'Write release notes']);
  await expect(page.locator('#filter-assignee option', { hasText: 'Lindiwe' })).toHaveCount(1);
  await expect(page.locator('#stat-total')).toHaveText('9');
});

test('a task needs a real title', async ({ page }) => {
  await page.getByRole('button', { name: 'Add task to To do' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill('   ');
  await dialog.getByRole('button', { name: 'Save task' }).click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(8);
});

test('edits a task, moves it with the status field and returns focus to it', async ({ page }) => {
  await cardByTitle(page, 'Set up analytics').click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await expect(dialog.getByLabel('Title')).toHaveValue('Set up analytics');
  await dialog.getByLabel('Title').fill('Set up privacy-friendly analytics');
  await dialog.getByLabel('Status').selectOption('done');
  await dialog.getByRole('button', { name: 'Save task' }).click();

  await expect.poll(() => titlesIn(page, 'done')).toContain('Set up privacy-friendly analytics');
  await expect.poll(() => titlesIn(page, 'todo')).not.toContain('Set up analytics');
  await expect(cardByTitle(page, 'Set up privacy-friendly analytics')).toBeFocused();
  await expect(page.locator('#stat-done')).toHaveText('38%');
});

test('deletes a task and can undo it', async ({ page }) => {
  await cardByTitle(page, 'Collect client logos').click();
  await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: 'Delete' }).click();
  await expect(cardByTitle(page, 'Collect client logos')).toHaveCount(0);
  await expect(toast(page)).toContainText('Deleted "Collect client logos"');

  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => titlesIn(page, 'todo')).toEqual(['Write homepage copy', 'Collect client logos', 'Set up analytics']);
});

test('treats typed HTML as plain text', async ({ page }) => {
  let alerted = false;
  page.on('dialog', async (d) => { alerted = true; await d.dismiss(); });
  const evil = '<img src=x onerror=alert(1)>';
  await page.getByRole('button', { name: 'Add task to To do' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill(evil);
  await dialog.getByLabel('Assignee').fill('<b>bold</b>');
  await dialog.getByRole('button', { name: 'Save task' }).click();

  await expect(cardByTitle(page, evil)).toHaveCount(1);
  await expect(page.locator('.card img, .card b')).toHaveCount(0);
  expect(alerted).toBe(false);
});
