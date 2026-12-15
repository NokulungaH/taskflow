/* TaskFlow: a small Kanban project board. Data lives in localStorage. */
(() => {
  'use strict';

  const STORAGE_KEY = 'taskflow:v1';
  const STATUSES = [
    { id: 'todo', name: 'To do' },
    { id: 'doing', name: 'In progress' },
    { id: 'review', name: 'Review' },
    { id: 'done', name: 'Done' },
  ];
  const PRIORITIES = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' };
  const COLORS = ['#5b4cdb', '#0f8b8d', '#e0712c', '#d6336c', '#2f9e44', '#1c7ed6'];
  const AVATAR_COLORS = ['#5b4cdb', '#0f8b8d', '#c2410c', '#be185d', '#2f7d32', '#1d4ed8', '#6d28d9', '#a16207'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- Dates (local calendar days) ---------- */
  const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => toDateStr(new Date());
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return toDateStr(d); };
  const dayNumber = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const daysFromToday = (s) => dayNumber(s) - dayNumber(today());
  const shortDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' }); };

  function dueInfo(task) {
    if (!task.due) return null;
    const diff = daysFromToday(task.due);
    if (task.status === 'done') return { cls: 'due-done', text: shortDate(task.due), long: `done, due date ${shortDate(task.due)}` };
    if (diff < 0) return { cls: 'due-overdue', text: `Overdue ${-diff}d`, long: `overdue by ${-diff} day${diff === -1 ? '' : 's'}` };
    if (diff === 0) return { cls: 'due-today', text: 'Due today', long: 'due today' };
    if (diff === 1) return { cls: 'due-soon', text: 'Tomorrow', long: 'due tomorrow' };
    if (diff <= 7) return { cls: 'due-soon', text: `In ${diff}d`, long: `due in ${diff} days` };
    return { cls: 'due-later', text: shortDate(task.due), long: `due ${shortDate(task.due)}` };
  }

  /* ---------- Data ---------- */
  function sampleData() {
    const web = uid(), home = uid();
    let order = 0;
    const t = (projectId, title, status, priority, assignee, dueIn, description = '') => ({
      id: uid(), projectId, title, description, status, priority, assignee,
      due: dueIn === null ? null : addDays(dueIn), order: order++, createdAt: Date.now(),
    });
    return {
      version: 1,
      activeProjectId: web,
      projects: [
        { id: web, name: 'Website relaunch (sample)', color: COLORS[0] },
        { id: home, name: 'Moving house (sample)', color: COLORS[1] },
      ],
      tasks: [
        t(web, 'Write homepage copy', 'todo', 'high', 'Thandi', 3, 'Headline, three benefits and a clear call to action.'),
        t(web, 'Collect client logos', 'todo', 'low', '', 10),
        t(web, 'Set up analytics', 'todo', 'medium', 'Sipho', null),
        t(web, 'Fix mobile menu focus trap', 'doing', 'urgent', 'Ayesha', -1, 'Focus escapes the menu when tabbing past the last link.'),
        t(web, 'Design pricing section', 'doing', 'high', 'Thandi', 1),
        t(web, 'Compress hero images', 'review', 'medium', 'Sipho', 0, 'Target under 200 KB each, WebP.'),
        t(web, 'Choose colour palette', 'done', 'medium', 'Thandi', -4),
        t(web, 'Agree on sitemap', 'done', 'low', 'Ayesha', -6),
        t(home, 'Book moving truck', 'todo', 'urgent', 'You', 2),
        t(home, 'Pack the kitchen', 'doing', 'medium', 'You', 5),
        t(home, 'Change address with the bank', 'todo', 'low', '', 14),
      ],
    };
  }

  // Accepts anything (localStorage, an imported file) and returns clean data or null.
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.projects) || !Array.isArray(raw.tasks)) return null;
    const projects = raw.projects
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim())
      .map((p) => ({ id: p.id, name: p.name.trim().slice(0, 60), color: COLORS.includes(p.color) ? p.color : COLORS[0] }));
    const ids = new Set(projects.map((p) => p.id));
    const statusIds = STATUSES.map((s) => s.id);
    const tasks = raw.tasks
      .filter((x) => x && typeof x.id === 'string' && ids.has(x.projectId) && typeof x.title === 'string' && x.title.trim())
      .map((x) => ({
        id: x.id,
        projectId: x.projectId,
        title: x.title.trim().slice(0, 140),
        description: String(x.description ?? '').slice(0, 2000),
        assignee: String(x.assignee ?? '').trim().slice(0, 40),
        priority: x.priority in PRIORITIES ? x.priority : 'medium',
        status: statusIds.includes(x.status) ? x.status : 'todo',
        due: typeof x.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.due) ? x.due : null,
        order: Number.isFinite(x.order) ? x.order : 0,
        createdAt: Number(x.createdAt) || Date.now(),
      }));
    if (!projects.length) projects.push({ id: uid(), name: 'My project', color: COLORS[0] });
    const activeProjectId = ids.has(raw.activeProjectId) ? raw.activeProjectId : projects[0].id;
    return { version: 1, activeProjectId, projects, tasks };
  }

  function loadState() {
    try {
      const saved = normalize(JSON.parse(localStorage.getItem(STORAGE_KEY)));
      if (saved) return saved;
    } catch { /* corrupt or blocked storage: fall through to sample data */ }
    return sampleData();
  }

  let state = loadState();
  let saveFailedShown = false;

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      if (!saveFailedShown) toast("Couldn't save. Your browser's storage is full or blocked, so changes will be lost on reload.");
      saveFailedShown = true;
    }
  }

  const activeProject = () => state.projects.find((p) => p.id === state.activeProjectId);
  const projectTasks = (pid = state.activeProjectId) => state.tasks.filter((t) => t.projectId === pid);
  const columnTasks = (status) => projectTasks().filter((t) => t.status === status).sort((a, b) => a.order - b.order);
  const taskById = (id) => state.tasks.find((t) => t.id === id);
  const people = () => [...new Set(state.tasks.map((t) => t.assignee).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  // Put a task into `status`, just before `beforeId` (or at the end).
  function placeTask(task, status, beforeId) {
    const list = columnTasks(status).filter((t) => t.id !== task.id);
    let idx = beforeId ? list.findIndex((t) => t.id === beforeId) : list.length;
    if (idx < 0) idx = list.length;
    const prev = list[idx - 1], next = list[idx];
    task.status = status;
    if (prev && next) task.order = (prev.order + next.order) / 2;
    else if (prev) task.order = prev.order + 1;
    else if (next) task.order = next.order - 1;
    else task.order = 0;
    // Orders get closer with every insert between two cards; spread them out again when needed.
    if (prev && next && next.order - prev.order < 1e-6) {
      [...list.slice(0, idx), task, ...list.slice(idx)].forEach((t, i) => { t.order = i; });
    }
  }

  /* ---------- Filters ---------- */
  const filterEls = { form: $('#filters'), search: $('#filter-search'), assignee: $('#filter-assignee'), priority: $('#filter-priority') };
  const filtersActive = () => Boolean(filterEls.search.value.trim() || filterEls.assignee.value || filterEls.priority.value);
  function matches(t) {
    const q = filterEls.search.value.trim().toLowerCase();
    if (q && !`${t.title} ${t.description} ${t.assignee}`.toLowerCase().includes(q)) return false;
    const a = filterEls.assignee.value;
    if (a === '__none' ? t.assignee : a && t.assignee !== a) return false;
    if (filterEls.priority.value && t.priority !== filterEls.priority.value) return false;
    return true;
  }

  /* ---------- Rendering ---------- */
  function initials(name) {
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts.at(-1)[0] : '')).toUpperCase();
  }
  function avatarColor(name) {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  }
  function make(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderTabs() {
    const ul = $('#project-tabs');
    ul.replaceChildren(...state.projects.map((p) => {
      const li = make('li');
      const b = make('button', 'project-tab');
      b.type = 'button';
      b.dataset.id = p.id;
      b.style.setProperty('--dot', p.color);
      b.setAttribute('aria-current', String(p.id === state.activeProjectId));
      const open = projectTasks(p.id).filter((t) => t.status !== 'done').length;
      b.append(make('span', 'dot'), make('span', '', p.name), make('span', 'count', String(open)));
      b.setAttribute('aria-label', `${p.name}, ${open} open task${open === 1 ? '' : 's'}`);
      li.append(b);
      return li;
    }));
    $('[aria-current="true"]', ul)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function renderHead() {
    const p = activeProject();
    document.title = `${p.name} | TaskFlow`;
    $('#project-title').textContent = p.name;
    $('#project-dot').style.setProperty('--dot', p.color);
    const tasks = projectTasks();
    const done = tasks.filter((t) => t.status === 'done').length;
    const open = tasks.filter((t) => t.status !== 'done' && t.due);
    const overdue = open.filter((t) => daysFromToday(t.due) < 0).length;
    const week = open.filter((t) => { const d = daysFromToday(t.due); return d >= 0 && d <= 7; }).length;
    const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    $('#stat-total').textContent = tasks.length;
    $('#stat-done').textContent = `${pct}%`;
    $('#stat-overdue').textContent = overdue;
    $('#stat-week').textContent = week;
    $('.stat-overdue').classList.toggle('has-overdue', overdue > 0);
    $('#progress-bar').style.width = `${pct}%`;
  }

  function renderPeople() {
    const list = people();
    const current = filterEls.assignee.value;
    const opts = [new Option('Everyone', ''), new Option('Unassigned', '__none'), ...list.map((n) => new Option(n, n))];
    filterEls.assignee.replaceChildren(...opts);
    filterEls.assignee.value = current === '__none' || list.includes(current) ? current : '';
    $('#people').replaceChildren(...list.map((n) => new Option(n)));
  }

  function cardFor(t) {
    const li = make('li', 'card');
    li.tabIndex = 0;
    li.dataset.id = t.id;
    li.dataset.priority = t.priority;
    li.setAttribute('aria-describedby', 'kbd-help');

    const top = make('div', 'card-top');
    top.append(make('span', `pill pill-${t.priority}`, PRIORITIES[t.priority]));
    const due = dueInfo(t);
    if (due) top.append(make('span', `pill ${due.cls}`, due.text));
    li.append(top, make('h3', 'card-title', t.title));
    if (t.description) li.append(make('p', 'card-desc', t.description));

    const foot = make('div', 'card-foot');
    const av = make('span', t.assignee ? 'avatar' : 'avatar avatar-none', t.assignee ? initials(t.assignee) : '?');
    av.setAttribute('aria-hidden', 'true');
    if (t.assignee) av.style.setProperty('--avatar', avatarColor(t.assignee));
    foot.append(av, make('span', '', t.assignee || 'Unassigned'));
    li.append(foot);

    li.setAttribute('aria-label', [t.title, `${PRIORITIES[t.priority]} priority`, due?.long, t.assignee ? `assigned to ${t.assignee}` : 'unassigned'].filter(Boolean).join(', '));
    return li;
  }

  function renderBoard() {
    const board = $('#board');
    if (!board.children.length) {
      board.append(...STATUSES.map((s) => {
        const col = make('section', 'column');
        col.dataset.status = s.id;
        col.setAttribute('aria-labelledby', `col-${s.id}`);
        const head = make('div', 'column-head');
        const h2 = make('h2');
        h2.id = `col-${s.id}`;
        h2.append(make('span', '', s.name), make('span', 'column-count', '0'));
        const add = make('button', 'add-task', '+ Add');
        add.type = 'button';
        add.dataset.status = s.id;
        add.setAttribute('aria-label', `Add task to ${s.name}`);
        head.append(h2, add);
        const ul = make('ul', 'card-list');
        ul.setAttribute('aria-labelledby', `col-${s.id}`);
        col.append(head, ul);
        return col;
      }));
    }
    const filtering = filtersActive();
    STATUSES.forEach((s) => {
      const col = $(`.column[data-status="${s.id}"]`, board);
      const all = columnTasks(s.id);
      const shown = all.filter(matches);
      $('.column-count', col).textContent = filtering ? `${shown.length}/${all.length}` : String(all.length);
      const ul = $('.card-list', col);
      const items = shown.map(cardFor);
      if (!items.length) items.push(make('li', 'empty', filtering && all.length ? 'No matching tasks' : 'Nothing here yet'));
      ul.replaceChildren(...items);
    });
  }

  function render() {
    renderTabs();
    renderHead();
    renderPeople();
    renderBoard();
  }

  function focusCard(id, flash) {
    const card = $(`.card[data-id="${CSS.escape(id)}"]`);
    if (!card) return;
    card.focus({ preventScroll: false });
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (flash) { card.classList.remove('just-moved'); void card.offsetWidth; card.classList.add('just-moved'); }
  }

  /* ---------- Toast ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(message, action) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(make('span', '', message));
    if (action) {
      const b = make('button', '', action.label);
      b.type = 'button';
      b.addEventListener('click', () => { action.run(); hideToast(); });
      toastEl.append(b);
    }
    requestAnimationFrame(() => toastEl.classList.add('is-visible'));
    toastTimer = setTimeout(hideToast, action ? 7000 : 3500);
  }
  function hideToast() {
    toastEl.classList.remove('is-visible');
    setTimeout(() => { if (!toastEl.classList.contains('is-visible')) toastEl.replaceChildren(); }, 300);
  }

  /* ---------- Dialogs ---------- */
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

  const confirmDialog = $('#confirm-dialog');
  function confirmBox(title, text, yesLabel = 'Yes') {
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yesLabel;
    confirmDialog.returnValue = '';
    confirmDialog.showModal();
    return new Promise((resolve) => {
      confirmDialog.addEventListener('close', () => resolve(confirmDialog.returnValue === 'yes'), { once: true });
    });
  }

  // Task editor
  const taskDialog = $('#task-dialog');
  const taskForm = $('#task-form');
  let editingId = null;
  let returnFocusId = null;
  taskForm.elements.status.replaceChildren(...STATUSES.map((s) => new Option(s.name, s.id)));

  function openTask(id, status = 'todo') {
    const t = id ? taskById(id) : null;
    editingId = t ? t.id : null;
    returnFocusId = editingId;
    $('#task-dialog-title').textContent = t ? 'Edit task' : 'New task';
    const f = taskForm.elements;
    f.title.value = t?.title ?? '';
    f.description.value = t?.description ?? '';
    f.status.value = t?.status ?? status;
    f.priority.value = t?.priority ?? 'medium';
    f.assignee.value = t?.assignee ?? '';
    f.due.value = t?.due ?? '';
    $('#task-delete').hidden = !t;
    taskDialog.showModal();
    f.title.focus();
  }

  taskForm.addEventListener('submit', (e) => {
    const f = taskForm.elements;
    const title = f.title.value.trim();
    if (!title) { e.preventDefault(); f.title.value = ''; f.title.reportValidity(); return; }
    const fields = {
      title: title.slice(0, 140),
      description: f.description.value.trim().slice(0, 2000),
      priority: f.priority.value in PRIORITIES ? f.priority.value : 'medium',
      assignee: f.assignee.value.trim().slice(0, 40),
      due: /^\d{4}-\d{2}-\d{2}$/.test(f.due.value) ? f.due.value : null,
    };
    const status = f.status.value;
    let task = editingId && taskById(editingId);
    if (task) {
      Object.assign(task, fields);
      if (task.status !== status) placeTask(task, status, null);
    } else {
      task = { id: uid(), projectId: state.activeProjectId, ...fields, status, order: 0, createdAt: Date.now() };
      state.tasks.push(task);
      placeTask(task, status, null);
    }
    returnFocusId = task.id;
    save();
    render();
    toast(editingId ? 'Task updated' : 'Task added');
  });

  taskDialog.addEventListener('close', () => {
    if (returnFocusId) requestAnimationFrame(() => focusCard(returnFocusId));
  });

  $('#task-delete').addEventListener('click', () => {
    const task = editingId && taskById(editingId);
    if (!task) return;
    returnFocusId = null;
    taskDialog.close();
    deleteTask(task);
  });

  function deleteTask(task) {
    const index = state.tasks.indexOf(task);
    state.tasks.splice(index, 1);
    save();
    render();
    toast(`Deleted "${task.title}"`, {
      label: 'Undo',
      run: () => {
        if (!state.projects.some((p) => p.id === task.projectId)) return;
        state.tasks.splice(Math.min(index, state.tasks.length), 0, task);
        save();
        render();
        focusCard(task.id);
      },
    });
  }

  // Project editor
  const projectDialog = $('#project-dialog');
  const projectForm = $('#project-form');
  let editingProjectId = null;
  $('#swatches').replaceChildren(...COLORS.map((c, i) => {
    const label = make('label', 'swatch');
    const input = make('input');
    input.type = 'radio';
    input.name = 'color';
    input.value = c;
    input.setAttribute('aria-label', `Colour ${i + 1}`);
    const span = make('span');
    span.style.setProperty('--swatch', c);
    label.append(input, span);
    return label;
  }));

  function openProject(id) {
    const p = id ? state.projects.find((x) => x.id === id) : null;
    editingProjectId = p?.id ?? null;
    $('#project-dialog-title').textContent = p ? 'Edit project' : 'New project';
    projectForm.elements.name.value = p?.name ?? '';
    const color = p?.color ?? COLORS[state.projects.length % COLORS.length];
    $$('input[name="color"]', projectForm).forEach((r) => { r.checked = r.value === color; });
    projectDialog.showModal();
    projectForm.elements.name.focus();
  }

  projectForm.addEventListener('submit', (e) => {
    const name = projectForm.elements.name.value.trim();
    if (!name) { e.preventDefault(); projectForm.elements.name.value = ''; projectForm.elements.name.reportValidity(); return; }
    const color = $('input[name="color"]:checked', projectForm)?.value ?? COLORS[0];
    if (editingProjectId) {
      Object.assign(state.projects.find((p) => p.id === editingProjectId), { name: name.slice(0, 60), color });
    } else {
      const p = { id: uid(), name: name.slice(0, 60), color };
      state.projects.push(p);
      state.activeProjectId = p.id;
      filterEls.form.reset();
    }
    save();
    render();
    toast(editingProjectId ? 'Project updated' : `Created "${name}"`);
  });

  /* ---------- Project menu ---------- */
  const menu = $('#project-menu');
  document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; $('summary', menu).focus(); } });

  menu.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    menu.open = false;
    if (action === 'rename') openProject(state.activeProjectId);
    if (action === 'export') exportData();
    if (action === 'import') $('#import-file').click();
    if (action === 'reset') {
      if (await confirmBox('Reset to sample data?', 'This replaces all your projects and tasks with the sample board. Export a backup first if you want to keep them.', 'Reset')) {
        state = sampleData();
        filterEls.form.reset();
        save();
        render();
        toast('Sample data restored');
      }
    }
    if (action === 'delete') {
      const p = activeProject();
      const count = projectTasks().length;
      if (state.projects.length === 1) { toast('You need at least one project. Create another one first.'); return; }
      if (await confirmBox(`Delete "${p.name}"?`, `This deletes the project and its ${count} task${count === 1 ? '' : 's'}. It can't be undone.`, 'Delete project')) {
        state.tasks = state.tasks.filter((t) => t.projectId !== p.id);
        state.projects = state.projects.filter((x) => x.id !== p.id);
        state.activeProjectId = state.projects[0].id;
        save();
        render();
        toast(`Deleted "${p.name}"`);
      }
    }
  });

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = make('a');
    a.href = URL.createObjectURL(blob);
    a.download = `taskflow-backup-${today()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Backup downloaded');
  }

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data = null;
    try { data = file.size < 5_000_000 ? normalize(JSON.parse(await file.text())) : null; } catch { data = null; }
    if (!data) { toast("That file isn't a TaskFlow backup."); return; }
    const n = data.tasks.length;
    if (await confirmBox('Import this backup?', `It has ${data.projects.length} project${data.projects.length === 1 ? '' : 's'} and ${n} task${n === 1 ? '' : 's'}, and will replace everything on your board now.`, 'Import')) {
      state = data;
      filterEls.form.reset();
      save();
      render();
      toast('Backup imported');
    }
  });

  /* ---------- Top-level events ---------- */
  $('#project-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.project-tab');
    if (!tab || tab.dataset.id === state.activeProjectId) return;
    state.activeProjectId = tab.dataset.id;
    filterEls.form.reset();
    save();
    render();
  });
  $('#new-project-btn').addEventListener('click', () => openProject(null));

  filterEls.form.addEventListener('input', renderBoard);
  filterEls.form.addEventListener('change', renderBoard);
  filterEls.form.addEventListener('submit', (e) => e.preventDefault());
  filterEls.form.addEventListener('reset', () => setTimeout(renderBoard));

  const board = $('#board');
  board.addEventListener('click', (e) => {
    const add = e.target.closest('.add-task');
    if (add) { openTask(null, add.dataset.status); return; }
    const card = e.target.closest('.card');
    if (card && !drag.suppressClick) openTask(card.dataset.id);
  });

  // Keyboard: Enter edits, Shift+arrows move, Delete removes.
  board.addEventListener('keydown', (e) => {
    const card = e.target.closest('.card');
    if (!card || drag.active) return;
    const task = taskById(card.dataset.id);
    if (!task) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTask(task.id); return; }
    if (e.key === 'Delete') { e.preventDefault(); deleteTask(task); return; }
    if (!e.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const col = STATUSES.findIndex((s) => s.id === task.status);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = col + (e.key === 'ArrowRight' ? 1 : -1);
      if (next < 0 || next >= STATUSES.length) return;
      placeTask(task, STATUSES[next].id, null);
      announceMove(task);
    } else {
      const visible = $$('.card', card.parentElement).map((c) => c.dataset.id);
      const i = visible.indexOf(task.id);
      if (e.key === 'ArrowUp' && i > 0) placeTask(task, task.status, visible[i - 1]);
      else if (e.key === 'ArrowDown' && i < visible.length - 1) placeTask(task, task.status, visible[i + 2] ?? null);
      else return;
    }
    save();
    render();
    focusCard(task.id, true);
  });

  function announceMove(task) {
    toast(`Moved "${task.title}" to ${STATUSES.find((s) => s.id === task.status).name}`);
  }

  /* ---------- Drag and drop (mouse, pen and touch via pointer events) ---------- */
  const drag = { active: false, suppressClick: false };
  const LONG_PRESS_MS = 250;
  const MOUSE_THRESHOLD = 6;
  const TOUCH_SLOP = 10;

  board.addEventListener('pointerdown', (e) => {
    if (drag.active || drag.pending || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const card = e.target.closest('.card');
    if (!card) return;
    drag.pending = { card, id: card.dataset.id, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, pointerId: e.pointerId, type: e.pointerType };
    if (e.pointerType !== 'mouse') {
      card.classList.add('is-pressing');
      drag.timer = setTimeout(() => startDrag(), LONG_PRESS_MS);
    }
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerCancel);
  });

  // Touch: once a drag has started, stop the page from scrolling under the finger.
  document.addEventListener('touchmove', (e) => { if (drag.active) e.preventDefault(); }, { passive: false });
  board.addEventListener('contextmenu', (e) => { if (drag.pending || drag.active) e.preventDefault(); });

  function onPointerMove(e) {
    const p = drag.pending;
    if (!p || e.pointerId !== p.pointerId) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!drag.active) {
      const dist = Math.hypot(p.x - p.startX, p.y - p.startY);
      if (p.type === 'mouse' && dist > MOUSE_THRESHOLD) startDrag();
      else if (p.type !== 'mouse' && dist > TOUCH_SLOP) endDrag(); // finger moved before long press: it's a scroll
      return;
    }
    e.preventDefault();
    updateDrag();
  }

  function startDrag() {
    const p = drag.pending;
    if (!p || drag.active) return;
    clearTimeout(drag.timer);
    p.card.classList.remove('is-pressing');
    menu.open = false;
    const rect = p.card.getBoundingClientRect();
    drag.active = true;
    drag.offsetX = p.startX - rect.left;
    drag.offsetY = p.startY - rect.top;
    drag.fromStatus = p.card.closest('.column').dataset.status;

    drag.ghost = p.card.cloneNode(true);
    drag.ghost.classList.add('drag-ghost');
    drag.ghost.removeAttribute('tabindex');
    drag.ghost.setAttribute('aria-hidden', 'true');
    drag.ghost.style.width = `${rect.width}px`;
    document.body.append(drag.ghost);

    drag.placeholder = make('li', 'drop-placeholder');
    drag.placeholder.style.height = `${rect.height}px`;
    p.card.after(drag.placeholder);
    p.card.classList.add('is-dragging');
    document.body.classList.add('is-dragging-card');
    if (p.type === 'touch') navigator.vibrate?.(15);

    updateDrag();
    drag.raf = requestAnimationFrame(autoScroll);
  }

  function updateDrag() {
    const { x, y } = drag.pending;
    drag.ghost.style.transform = `translate(${x - drag.offsetX}px, ${y - drag.offsetY}px) rotate(2deg)`;

    // Pick the column by horizontal position, so dropping below a short column still works.
    const column = $$('.column', board).find((c) => { const r = c.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8; });
    $$('.column', board).forEach((c) => c.classList.toggle('is-over', c === column));
    if (!column) return;
    const list = $('.card-list', column);
    const cards = $$('.card:not(.is-dragging)', list);
    const before = cards.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    if (before) { if (before.previousElementSibling !== drag.placeholder) list.insertBefore(drag.placeholder, before); }
    else if (list.lastElementChild !== drag.placeholder) list.append(drag.placeholder);
  }

  // Scroll the board sideways and the page up/down when dragging near an edge.
  function autoScroll() {
    if (!drag.active) return;
    const { x, y } = drag.pending;
    const edge = 60;
    const speed = (d) => Math.round(Math.max(0, edge - d) / 4);
    const b = board.getBoundingClientRect();
    const dx = speed(x - b.left) ? -speed(x - b.left) : speed(b.right - x);
    const dy = speed(y) ? -speed(y) : speed(window.innerHeight - y);
    if (dx) board.scrollLeft += dx;
    if (dy) window.scrollBy(0, dy);
    if (dx || dy) updateDrag();
    drag.raf = requestAnimationFrame(autoScroll);
  }

  function onPointerUp(e) {
    if (drag.pending && e.pointerId !== drag.pending.pointerId) return;
    if (!drag.active) { endDrag(); return; }
    const list = drag.placeholder.parentElement;
    const status = list?.closest('.column')?.dataset.status;
    let next = drag.placeholder.nextElementSibling;
    while (next && !(next.classList.contains('card') && !next.classList.contains('is-dragging'))) next = next.nextElementSibling;
    const task = taskById(drag.pending.id);
    const from = drag.fromStatus;
    endDrag();
    // The click that follows a drop must not open the editor.
    drag.suppressClick = true;
    setTimeout(() => { drag.suppressClick = false; }, 0);
    if (!task || !status) { render(); return; }
    placeTask(task, status, next?.dataset.id ?? null);
    save();
    render();
    if (status !== from) announceMove(task);
    const moved = $(`.card[data-id="${CSS.escape(task.id)}"]`);
    if (moved) { moved.classList.add('just-moved'); }
  }

  function onPointerCancel() {
    endDrag();
    if (drag.wasActive) render();
  }

  function endDrag() {
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.raf);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    drag.pending?.card.classList.remove('is-pressing', 'is-dragging');
    drag.ghost?.remove();
    drag.placeholder?.remove();
    $$('.column.is-over', board).forEach((c) => c.classList.remove('is-over'));
    document.body.classList.remove('is-dragging-card');
    drag.wasActive = drag.active;
    Object.assign(drag, { active: false, pending: null, ghost: null, placeholder: null });
  }

  // Escape cancels a drag and puts the card back.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag.active) { e.preventDefault(); endDrag(); render(); toast('Move cancelled'); }
  });

  /* ---------- Keep tabs in sync ---------- */
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || drag.active) return;
    try {
      const next = normalize(JSON.parse(e.newValue));
      if (!next) return;
      next.activeProjectId = next.projects.some((p) => p.id === state.activeProjectId) ? state.activeProjectId : next.activeProjectId;
      state = next;
      render();
    } catch { /* ignore */ }
  });

  // Overdue labels change at midnight; refresh when the tab comes back.
  let renderedDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && today() !== renderedDay) { renderedDay = today(); render(); }
  });

  $('#year').textContent = new Date().getFullYear();
  render();
  save();
})();
