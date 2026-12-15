// Shared test setup: a fixed "today", no web fonts, and a check that no test
// ends with errors in the browser console.
const base = require('@playwright/test');

const { expect } = base;
const FIXED_NOW = new Date('2026-03-10T09:00:00+02:00'); // a Tuesday, Johannesburg time

const test = base.test.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    // Fonts are cosmetic; serving them empty keeps tests fast and independent of the network.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.clock.setFixedTime(FIXED_NOW);
    await use(page);
    expect(errors, 'browser console should have no errors').toEqual([]);
  },
});

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cardByTitle = (page, title) => page.locator('.card').filter({
  has: page.locator('.card-title').filter({ hasText: new RegExp(`^${escapeRe(title)}$`) }),
});
const column = (page, status) => page.locator(`.column[data-status="${status}"]`);
const titlesIn = (page, status) => column(page, status).locator('.card-title').allTextContents();
const toast = (page) => page.locator('#toast');

async function openBoard(page) {
  await page.goto('./');
  await expect(page.locator('.card').first()).toBeVisible();
}

async function openMenuItem(page, name) {
  await page.locator('#project-menu summary').click();
  await page.getByRole('button', { name }).click();
}

// Drag with a real mouse: press, nudge past the drag threshold, glide, release.
// `target` is { before: 'Card title' } or { status: 'review' }. The drop point is measured
// again after the glide: grabbing a card near the window edge starts auto-scroll, so a
// point measured before the drag can be stale by the time the mouse gets there.
async function mouseDrag(page, source, target, { release = true } = {}) {
  await source.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const b = await source.boundingBox();
  const sx = b.x + b.width / 2, sy = b.y + Math.min(20, b.height / 2);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 12, sy + 12, { steps: 3 });
  let to = await dropPoint(page, target);
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.waitForTimeout(100); // let any auto-scroll settle
  to = await dropPoint(page, target);
  await page.mouse.move(to.x, to.y, { steps: 2 });
  if (release) await page.mouse.up();
}

// A point just above a card (drop before it), or low down in a column (drop at the end).
async function dropPoint(page, { status, before }) {
  if (before) {
    const b = await cardByTitle(page, before).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + 8 };
  }
  const c = await column(page, status).boundingBox();
  const viewport = page.viewportSize();
  return { x: c.x + c.width / 2, y: Math.min(c.y + c.height - 15, viewport.height - 80) };
}

// Touch drag: press and hold, then move. Pointer events are dispatched in the page
// because Playwright's touchscreen API only supports taps.
async function touchDrag(page, title, toStatus, { holdMs = 350, moveEarly = false } = {}) {
  return page.evaluate(async ({ title, toStatus, holdMs, moveEarly }) => {
    const card = [...document.querySelectorAll('.card')].find((c) => c.querySelector('.card-title').textContent === title);
    const from = card.getBoundingClientRect();
    const colEl = document.querySelector(`.column[data-status="${toStatus}"]`);
    const sx = from.left + 20, sy = from.top + 20;
    const fire = (type, el, x, y) => el.dispatchEvent(new PointerEvent(type, {
      pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true,
    }));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const glide = (x0, y0, x1, y1) => { for (let i = 1; i <= 8; i++) fire('pointermove', document, x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8); };

    fire('pointerdown', card, sx, sy);
    if (moveEarly) fire('pointermove', document, sx + 30, sy + 30); // a swipe, not a hold
    await sleep(holdMs);
    const ghostDuringDrag = Boolean(document.querySelector('.drag-ghost'));

    let x = sx, y = sy;
    // Target column off-screen? Hold near the right edge so the board scrolls, as a finger would.
    if (colEl.getBoundingClientRect().left > window.innerWidth - 100) {
      const ex = window.innerWidth - 8, ey = sy + 40;
      glide(x, y, ex, ey);
      [x, y] = [ex, ey];
      for (let i = 0; i < 80 && colEl.getBoundingClientRect().left > window.innerWidth - 140; i++) {
        await sleep(50);
        fire('pointermove', document, ex, ey);
      }
    }
    const col = colEl.getBoundingClientRect();
    const tx = col.left + 30, ty = Math.min(col.top + 120, window.innerHeight - 80);
    glide(x, y, tx, ty);
    fire('pointerup', document, tx, ty);
    return { ghostDuringDrag };
  }, { title, toStatus, holdMs, moveEarly });
}

module.exports = {
  test, expect, FIXED_NOW, cardByTitle, column, titlesIn, toast, openBoard, openMenuItem, mouseDrag, dropPoint, touchDrag,
};
