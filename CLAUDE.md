# CLAUDE.md: TaskFlow

A personal showcase project by Nokulunga Hlongwa: a mini project management board
(projects, Kanban columns with drag and drop, priorities, deadlines). Hosted on GitHub
Pages. Read this file fully before making changes.

## Project facts

- **Name:** TaskFlow
- **Owner:** Nokulunga Hlongwa (GitHub: NokulungaH), Durban, South Africa
- **What it is:** a portfolio piece to show front-end development skills to employers
- **Data:** stored only in the visitor's browser (`localStorage` key `taskflow:v1`);
  export/import as JSON. No backend.
- **Sample data:** two clearly labelled sample projects with fictional first names.
- **Brand colors:** indigo `#5b4cdb`, ink `#1b1d2a`, paper `#f3f2ee`
- **Fonts:** Space Grotesk (headings), Inter (body)
- **Links:** Beach Day https://nokulungah.github.io/beach-day/, portfolio
  https://nokulungah.github.io/qa-engineer-portfolio/
- **Don't** mention AI tooling in the site copy.

## Tech rules

- Plain **HTML, CSS and vanilla JavaScript only** for the site. No frameworks, no build
  step. `package.json` is for the tests only; the site never loads anything from it.
- All paths must be **relative**.
- Theme through the CSS custom properties at the top of `css/styles.css`. Dark-mode
  values are repeated in two blocks (`[data-theme="dark"]` and the
  `prefers-color-scheme` block); change both together.
- Keep `.nojekyll` in the root.
- No external dependencies except Google Fonts.
- `js/core.js` holds pure logic (no DOM) and is loaded by the page and by the unit
  tests; `js/app.js` is the interface. User text is always rendered with `textContent`
  (never `innerHTML`). Anything loaded from storage or an imported file goes through
  `normalize()`; add new fields there with safe defaults so old saved boards still load.

## Tests

- `npm test` runs unit tests (`tests/unit`, Node's test runner) and Playwright tests
  (`tests/e2e`, desktop + Pixel 7 projects, axe-core accessibility checks).
- CI: `.github/workflows/ci.yml` runs on every push and pull request. Keep it green.
- Tests use a fixed date (2026-03-10, Africa/Johannesburg) and fail on any browser
  console error. No retries: fix flaky tests instead.
- Add or update tests with every behaviour change.
- Drag and drop uses pointer events (mouse, pen, touch with long press), not the
  HTML5 drag API, so it works on phones. Keyboard alternative: Shift + arrows.

## Quality bar

- Mobile-first; check at 375px. Columns scroll sideways with snap on small screens
  (snap is turned off while dragging so edge auto-scroll works).
- Accessible: landmarks, one `h1`, visible focus, dialogs via `<dialog>`, keyboard
  moves, status messages in an `aria-live` toast, `prefers-reduced-motion` respected.

## Visibility

Kept out of search engines for now (`noindex` meta + `robots.txt`). Only remove those
when the owner asks to make it public; then add a `sitemap.xml`.

## Git workflow

- Commit in small, descriptive steps. Push to `main`; Pages deploys from `main` / root.
