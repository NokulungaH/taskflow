const { test, expect, FIXED_NOW, openBoard, openMenuItem, cardByTitle, toast } = require('./fixtures');

const STORAGE_KEY = 'taskflow:v1';

test('keeps changes after a reload', async ({ page }) => {
  await openBoard(page);
  await page.getByRole('button', { name: 'Add task to To do' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill('Remember me');
  await dialog.getByRole('button', { name: 'Save task' }).click();
  await page.reload();
  await expect(cardByTitle(page, 'Remember me')).toHaveCount(1);
});

test('exports a backup and imports it again', async ({ page }) => {
  await openBoard(page);
  const downloadPromise = page.waitForEvent('download');
  await openMenuItem(page, 'Export backup (JSON)');
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('taskflow-backup-2026-03-10.json');
  const file = await download.path();

  await cardByTitle(page, 'Agree on sitemap').focus();
  await page.keyboard.press('Delete');
  await expect(cardByTitle(page, 'Agree on sitemap')).toHaveCount(0);

  await page.locator('#import-file').setInputFiles(file);
  const confirm = page.getByRole('dialog', { name: 'Import this backup?' });
  await expect(confirm).toContainText('2 projects and 11 tasks');
  await confirm.getByRole('button', { name: 'Import' }).click();
  await expect(cardByTitle(page, 'Agree on sitemap')).toHaveCount(1);
  await expect(toast(page)).toHaveText('Backup imported');
});

test('rejects a file that is not a backup, without touching the board', async ({ page }) => {
  await openBoard(page);
  await page.locator('#import-file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
  await expect(toast(page)).toHaveText("That file isn't a TaskFlow backup.");
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.card')).toHaveCount(8);
});

test('recovers from corrupted storage by showing the sample board', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '{not json'), STORAGE_KEY);
  await openBoard(page);
  await expect(page.locator('.card')).toHaveCount(8);
});

test('opens boards saved before labels and subtasks existed', async ({ page }) => {
  const legacy = {
    version: 1,
    activeProjectId: 'p1',
    projects: [{ id: 'p1', name: 'Old board', color: '#5b4cdb' }],
    tasks: [{ id: 't1', projectId: 'p1', title: 'Legacy task', status: 'doing', priority: 'high', assignee: '', due: null, order: 0 }],
  };
  await page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('seeded')) { localStorage.setItem(key, value); sessionStorage.setItem('seeded', '1'); }
  }, [STORAGE_KEY, JSON.stringify(legacy)]);
  await page.goto('./');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Old board');
  await expect(cardByTitle(page, 'Legacy task')).toHaveAttribute('aria-label', 'Legacy task, High priority, unassigned');
  await cardByTitle(page, 'Legacy task').click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await expect(dialog.locator('.subtask')).toHaveCount(0);
  await dialog.getByLabel('New label name').fill('Migrated');
  await dialog.getByRole('button', { name: 'Add label' }).click();
  await dialog.getByRole('button', { name: 'Save task' }).click();
  await expect(cardByTitle(page, 'Legacy task').locator('.label-chip')).toHaveText(['Migrated']);
});

test('stays in sync across two open tabs', async ({ page, context }) => {
  await openBoard(page);
  const other = await context.newPage();
  await other.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await other.clock.setFixedTime(FIXED_NOW);
  await openBoard(other);

  await page.getByRole('button', { name: 'Add task to Done' }).click();
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Title').fill('Seen in both tabs');
  await dialog.getByRole('button', { name: 'Save task' }).click();

  await expect(cardByTitle(other, 'Seen in both tabs')).toHaveCount(1);
});
