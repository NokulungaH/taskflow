const { test, expect, openBoard, openMenuItem, column, toast } = require('./fixtures');

test.beforeEach(async ({ page }) => { await openBoard(page); });

test('filters by priority and assignee, with filtered counts', async ({ page }) => {
  await page.locator('#filters').getByLabel('Priority').selectOption('high');
  await expect(page.locator('.card-title')).toHaveText(['Write homepage copy', 'Design pricing section']);
  await expect(column(page, 'todo').locator('.column-count')).toHaveText('1/3');

  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.locator('.card')).toHaveCount(8);

  await page.locator('#filters').getByLabel('Assignee').selectOption({ label: 'Unassigned' });
  await expect(page.locator('.card-title')).toHaveText(['Collect client logos']);
});

test('shows a helpful empty state when nothing matches', async ({ page }) => {
  await page.getByRole('searchbox', { name: 'Search tasks' }).fill('zzz');
  await expect(page.locator('.empty')).toHaveText(Array(4).fill('No matching tasks'));
});

test('creates, switches, renames and deletes projects', async ({ page }) => {
  await page.getByRole('button', { name: '+ New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'New project' });
  await dialog.getByLabel('Project name').fill('Job hunt');
  await dialog.getByRole('button', { name: 'Save project' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Job hunt');
  await expect(page.locator('.empty')).toHaveText(Array(4).fill('Nothing here yet'));
  await expect(page.getByRole('button', { name: 'Job hunt, 0 open tasks' })).toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveTitle('Job hunt | TaskFlow');

  await page.getByRole('button', { name: /^Moving house \(sample\)/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moving house (sample)');
  await expect(page.locator('.card')).toHaveCount(3);

  await openMenuItem(page, 'Rename or recolour');
  const edit = page.getByRole('dialog', { name: 'Edit project' });
  await edit.getByLabel('Project name').fill('Moving to Durban');
  await edit.getByRole('button', { name: 'Save project' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moving to Durban');

  await openMenuItem(page, 'Delete project');
  const confirm = page.getByRole('dialog', { name: 'Delete "Moving to Durban"?' });
  await expect(confirm).toContainText('its 3 tasks');
  await confirm.getByRole('button', { name: 'Delete project' }).click();
  await expect(page.locator('.project-tab')).toHaveCount(2);
  await expect(toast(page)).toHaveText('Deleted "Moving to Durban"');
});

test('cancelling the delete confirmation keeps the project', async ({ page }) => {
  await openMenuItem(page, 'Delete project');
  await page.getByRole('dialog', { name: /^Delete/ }).getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.project-tab')).toHaveCount(2);
  await expect(page.locator('.card')).toHaveCount(8);
});

test('the last project cannot be deleted', async ({ page }) => {
  await openMenuItem(page, 'Delete project');
  await page.getByRole('dialog', { name: /^Delete/ }).getByRole('button', { name: 'Delete project' }).click();
  await openMenuItem(page, 'Delete project');
  await expect(toast(page)).toHaveText('You need at least one project. Create another one first.');
  await expect(page.locator('.project-tab')).toHaveCount(1);
});
