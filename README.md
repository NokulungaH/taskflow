# TaskFlow

[![CI](https://github.com/NokulungaH/taskflow/actions/workflows/ci.yml/badge.svg)](https://github.com/NokulungaH/taskflow/actions/workflows/ci.yml)

A mini project management board: create projects, assign tasks, drag cards between
Kanban columns, set priorities and track deadlines.

Live: https://nokulungah.github.io/taskflow/

## Features

- **Projects:** create, rename, recolour and delete; switch with tabs that show open
  task counts.
- **Kanban board:** To do, In progress, Review and Done columns.
- **Drag and drop** with mouse, pen and touch (press and hold on a phone), including
  auto-scroll near edges, a drop placeholder, and Escape to cancel. Built on pointer
  events, with no library.
- **Keyboard moves:** Shift + ←/→ changes column, Shift + ↑/↓ reorders, Enter edits,
  Delete removes.
- **Tasks:** title, description, assignee, priority (urgent to low), due date,
  **subtasks** (checklist with progress on the card) and **labels**.
- **Labels:** shared across projects, created straight from a task, renamed or deleted
  in a label manager, and usable as a filter.
- **Deadlines:** overdue, due today, tomorrow and in N days badges; project stats for
  overdue and due-this-week tasks, with a progress bar.
- **Filters:** search (titles, descriptions, people, labels and subtasks), assignee,
  priority and label.
- **Dark mode:** System, Light or Dark, remembered per browser and applied before the
  first paint, so there's no flash of the wrong theme.
- **Undo** for deleted tasks.
- **Saved in your browser**, synced across open tabs, with JSON export and import that
  validates the file before replacing anything. Older saved boards are upgraded
  automatically.

## Testing

Every push runs the full suite on GitHub Actions (see the badge above).

| Layer | Tool | What it covers |
| --- | --- | --- |
| Unit | Node's built-in test runner | Date maths (month, year and leap-day edges), deadline badges, card ordering (including renumbering after many inserts), validation of saved and imported data, filters and stats |
| End-to-end | Playwright (Chromium) | Creating, editing and deleting tasks; undo; mouse drag and drop between and within columns; keyboard moves and focus handling; subtasks and labels; filters; projects; export/import; corrupted and old saved data; syncing between tabs; dark mode; typed HTML shown as text |
| Mobile | Playwright, Pixel 7 profile | Press-and-hold drag with edge auto-scroll, swipe-to-scroll, tap to edit, no sideways overflow |
| Accessibility | axe-core | WCAG 2.1 A/AA checks in light and dark themes, with dialogs open |

Tests run against a fixed date and time zone, so deadline results are the same on any
day. Retries are off: a flaky test is a bug to fix. Failed runs upload a Playwright
report with traces and screenshots.

The workflow can also be started by hand with a **stress test** setting that runs every
browser test many times over, to flush out flaky behaviour. A 10× run caught a drag test
that failed 6 times in 480: grabbing a card near the bottom of the window started the
board's auto-scroll, so the test dropped at a spot it had measured before the page moved.
The test now re-measures its target after moving. The app also places a card where the
pointer is released, in case the browser skips the last move event.

Run them yourself (Node 20 or newer):

```
npm install
npx playwright install chromium
npm test
```

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step, no backend.
`js/core.js` holds the pure logic (shared by the page and the unit tests) and
`js/app.js` the interface. Card ordering uses fractional indexes, so a move only
updates the card that moved.

## Run locally

Open `index.html` in a browser, or run `npm run serve` and visit http://localhost:4173.

Built by Nokulunga Hlongwa, Durban.
