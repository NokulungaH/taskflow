# TaskFlow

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
- **Tasks:** title, description, assignee, priority (urgent to low) and due date.
- **Deadlines:** overdue, due today, tomorrow and in N days badges; project stats for
  overdue and due-this-week tasks, with a progress bar.
- **Filters:** search, assignee and priority.
- **Undo** for deleted tasks.
- **Saved in your browser**, synced across open tabs, with JSON export and import that
  validates the file before replacing anything.

## Tech

Plain HTML, CSS and JavaScript. No framework, no build step, no backend.
Card ordering uses fractional indexes, so a move only updates the card that moved.

## Run locally

Open `index.html` in a browser, or serve the folder with any static server.

Built by Nokulunga Hlongwa, Durban.
