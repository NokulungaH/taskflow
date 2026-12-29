const { test, expect, openBoard, openMenuItem, cardByTitle, column, toast } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('adds, ticks and removes subtasks', async ({ page }) => {
  await cardByTitle(page, 'Collect client logos').click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  const input = dialog.getByLabel('New subtask');

  await input.fill('Email clients');
  await input.press('Enter'); // adds the subtask; must not submit the form
  await input.fill('Resize logos');
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.subtask')).toHaveCount(2);

  await dialog.getByRole('checkbox', { name: 'Email clients' }).check();
  await expect(dialog.locator('#subtask-count')).toHaveText('(1/2)');
  await dialog.getByRole('button', { name: 'Remove subtask: Resize logos' }).click();
  await expect(dialog.locator('.subtask')).toHaveCount(1);

  await input.fill('Collect SVG versions'); // typed but not added: Save keeps it
  await dialog.getByRole('button', { name: 'Save task' }).click();

  const card = cardByTitle(page, 'Collect client logos');
  await expect(card.locator('.subtask-pill')).toHaveText('☑ 1/2');
  await expect(card).toHaveAttribute('aria-label', /1 of 2 subtasks done/);

  await card.click();
  await expect(dialog.getByRole('checkbox', { name: 'Email clients' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Collect SVG versions' })).not.toBeChecked();
});

test('cancelling the editor throws away subtask changes', async ({ page }) => {
  const card = cardByTitle(page, 'Compress hero images');
  await expect(card.locator('.subtask-pill')).toHaveText('☑ 2/2');
  await expect(card.locator('.subtask-pill')).toHaveClass(/is-complete/);
  await card.click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await dialog.getByRole('checkbox', { name: 'Export WebP' }).uncheck();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(card.locator('.subtask-pill')).toHaveText('☑ 2/2');
});

test('creates labels, reuses existing ones regardless of case, and filters by label', async ({ page }) => {
  await cardByTitle(page, 'Set up analytics').click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  const input = dialog.getByLabel('New label name');
  await input.fill('Tracking');
  await input.press('Enter');
  await input.fill('design');
  await dialog.getByRole('button', { name: 'Add label' }).click();
  await expect(dialog.getByRole('checkbox', { name: /Tracking/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /Design/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /design/i })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Save task' }).click();

  const card = cardByTitle(page, 'Set up analytics');
  await expect(card).toHaveAttribute('aria-label', /labels: Dev, Tracking, Design/);
  await expect(card.locator('.label-chip')).toHaveText(['Dev', 'Tracking', 'Design']);

  await page.locator('#filters').getByLabel('Label').selectOption({ label: 'Tracking' });
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(column(page, 'todo').locator('.column-count')).toHaveText('1/3');
});

test('renames and deletes labels from the label manager', async ({ page }) => {
  await openMenuItem(page, 'Manage labels');
  const dialog = page.getByRole('dialog', { name: 'Manage labels' });
  await dialog.getByLabel('Name for label Design').fill('UI design');
  await dialog.getByRole('button', { name: 'Delete label Bug (used on 1 task)' }).click();
  await dialog.getByRole('button', { name: 'Save labels' }).click();

  await expect(toast(page)).toHaveText('Labels saved, 1 label deleted');
  await expect(cardByTitle(page, 'Design pricing section').locator('.label-chip')).toHaveText(['UI design']);
  await expect(cardByTitle(page, 'Fix mobile menu focus trap').locator('.label-chip')).toHaveText(['Dev']);
  await expect(page.locator('#filter-label option')).toHaveText(['Any', 'UI design', 'Content', 'Dev', 'Admin']);
});

test('labels cannot be renamed to a name that is taken or blank', async ({ page }) => {
  await openMenuItem(page, 'Manage labels');
  const dialog = page.getByRole('dialog', { name: 'Manage labels' });
  const bug = dialog.getByLabel('Name for label Bug');
  const save = dialog.getByRole('button', { name: 'Save labels' });

  await bug.fill('design');
  await save.click();
  await expect(dialog).toBeVisible();
  expect(await bug.evaluate((el) => el.validationMessage)).toBe('Another label already has this name.');
  await bug.fill('   ');
  await save.click();
  expect(await bug.evaluate((el) => el.validationMessage)).toBe('Give this label a name.');

  await bug.fill('Defect');
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#filter-label option')).toHaveText(['Any', 'Design', 'Defect', 'Content', 'Dev', 'Admin']);
});

test('search also matches subtasks and label names', async ({ page }) => {
  const search = page.getByRole('searchbox', { name: 'Search tasks' });
  await search.fill('trap focus inside');
  await expect(page.locator('.card-title')).toHaveText(['Fix mobile menu focus trap']);
  await search.fill('content');
  await expect(page.locator('.card-title')).toHaveText(['Write homepage copy', 'Collect client logos']);
});
