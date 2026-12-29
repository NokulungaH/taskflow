/* TaskFlow: UI layer. Pure logic lives in js/core.js (window.TaskFlowCore). */
(() => {
  'use strict';

  const {
    STATUSES, PRIORITIES, COLORS, LABEL_COLORS, LIMITS,
    uid, toDateStr, isDateStr, dueInfo, normalize, placeTask, columnOf, matchesFilters,
    projectStats, subtaskProgress, sampleData,
  } = window.TaskFlowCore;

  const STORAGE_KEY = 'taskflow:v1';
  const UNREADABLE_KEY = 'taskflow:unreadable';
  const THEME_KEY = 'taskflow:theme';
  const AVATAR_COLORS = ['#5b4cdb', '#0b7275', '#c2410c', '#be185d', '#2f7d32', '#1d4ed8', '#6d28d9', '#a16207'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const today = () => toDateStr(new Date());
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function make(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ---------- State and storage ---------- */
  let unreadable = null; // saved text that couldn't be opened as a board
  let keepStored = false; // true if that text couldn't be copied, so it must not be overwritten on load
  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* blocked storage: use the sample board */ }
    if (raw !== null) {
      try {
        const saved = normalize(JSON.parse(raw));
        if (saved) return saved;
      } catch { /* not valid JSON: handled below */ }
      unreadable = raw;
      try { localStorage.setItem(UNREADABLE_KEY, raw); } catch { keepStored = true; }
    }
    return sampleData(today());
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
  const taskById = (id) => state.tasks.find((t) => t.id === id);
  const labelById = (id) => state.labels.find((l) => l.id === id);
  const people = () => [...new Set(state.tasks.map((t) => t.assignee).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const move = (task, status, beforeId) => placeTask(state.tasks, task, status, beforeId);

  /* ---------- Theme ---------- */
  const THEMES = ['system', 'light', 'dark'];
  const THEME_UI = { system: ['◐', 'System'], light: ['☀', 'Light'], dark: ['☾', 'Dark'] };
  const themeBtn = $('#theme-btn');
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    $('.theme-icon', themeBtn).textContent = THEME_UI[theme][0];
    $('.theme-text', themeBtn).textContent = THEME_UI[theme][1];
    themeBtn.setAttribute('aria-label', `Theme: ${THEME_UI[theme][1]}. Switch to ${THEME_UI[next][1].toLowerCase()}`);
  }
  themeBtn.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length] || 'system';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch { /* not saved, still applied */ }
  });
  applyTheme(THEMES.includes(document.documentElement.dataset.theme) ? document.documentElement.dataset.theme : 'system');

  /* ---------- Filters ---------- */
  const filterEls = {
    form: $('#filters'), search: $('#filter-search'), assignee: $('#filter-assignee'),
    priority: $('#filter-priority'), label: $('#filter-label'),
  };
  const currentFilters = () => ({
    search: filterEls.search.value, assignee: filterEls.assignee.value,
    priority: filterEls.priority.value, label: filterEls.label.value,
  });
  const filtersActive = () => Object.values(currentFilters()).some((v) => v.trim());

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
  function labelChip(label) {
    const chip = make('span', 'label-chip');
    chip.style.setProperty('--label', label.color);
    chip.append(make('span', 'label-dot'), make('span', '', label.name));
    return chip;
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
      b.setAttribute('aria-label', `${p.name}, ${plural(open, 'open task')}`);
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
    const s = projectStats(projectTasks(), today());
    $('#stat-total').textContent = s.total;
    $('#stat-done').textContent = `${s.pct}%`;
    $('#stat-overdue').textContent = s.overdue;
    $('#stat-week').textContent = s.dueSoon;
    $('.stat-overdue').classList.toggle('has-overdue', s.overdue > 0);
    $('#progress-bar').style.width = `${s.pct}%`;
  }

  function renderFilterOptions() {
    const list = people();
    const a = filterEls.assignee.value;
    filterEls.assignee.replaceChildren(new Option('Everyone', ''), new Option('Unassigned', '__none'), ...list.map((n) => new Option(n, n)));
    filterEls.assignee.value = a === '__none' || list.includes(a) ? a : '';
    $('#people').replaceChildren(...list.map((n) => new Option(n)));

    const l = filterEls.label.value;
    filterEls.label.replaceChildren(new Option('Any', ''), ...state.labels.map((x) => new Option(x.name, x.id)));
    filterEls.label.value = labelById(l) ? l : '';
  }

  function cardFor(t) {
    const li = make('li', 'card');
    li.tabIndex = 0;
    li.dataset.id = t.id;
    li.dataset.priority = t.priority;
    li.setAttribute('aria-describedby', 'kbd-help');

    const top = make('div', 'card-top');
    top.append(make('span', `pill pill-${t.priority}`, PRIORITIES[t.priority]));
    const due = dueInfo(t, today());
    if (due) top.append(make('span', `pill due-${due.kind}`, due.text));
    li.append(top, make('h3', 'card-title', t.title));
    if (t.description) li.append(make('p', 'card-desc', t.description));

    const labels = t.labels.map(labelById).filter(Boolean);
    if (labels.length) {
      const row = make('div', 'card-labels');
      row.append(...labels.map(labelChip));
      li.append(row);
    }

    const foot = make('div', 'card-foot');
    const av = make('span', t.assignee ? 'avatar' : 'avatar avatar-none', t.assignee ? initials(t.assignee) : '?');
    av.setAttribute('aria-hidden', 'true');
    if (t.assignee) av.style.setProperty('--avatar', avatarColor(t.assignee));
    foot.append(av, make('span', 'card-assignee', t.assignee || 'Unassigned'));
    const prog = subtaskProgress(t);
    if (prog.total) {
      const st = make('span', `subtask-pill${prog.done === prog.total ? ' is-complete' : ''}`, `☑ ${prog.done}/${prog.total}`);
      st.setAttribute('aria-hidden', 'true');
      foot.append(st);
    }
    li.append(foot);

    li.setAttribute('aria-label', [
      t.title,
      `${PRIORITIES[t.priority]} priority`,
      due?.long,
      t.assignee ? `assigned to ${t.assignee}` : 'unassigned',
      labels.length ? `labels: ${labels.map((l) => l.name).join(', ')}` : null,
      prog.total ? `${prog.done} of ${plural(prog.total, 'subtask')} done` : null,
    ].filter(Boolean).join(', '));
    return li;
  }

  const board = $('#board');
  function renderBoard() {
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
    const filters = currentFilters();
    const filtering = filtersActive();
    STATUSES.forEach((s) => {
      const col = $(`.column[data-status="${s.id}"]`, board);
      const all = columnOf(state.tasks, state.activeProjectId, s.id);
      const shown = all.filter((t) => matchesFilters(t, filters, state.labels));
      $('.column-count', col).textContent = filtering ? `${shown.length}/${all.length}` : String(all.length);
      const items = shown.map(cardFor);
      if (!items.length) items.push(make('li', 'empty', filtering && all.length ? 'No matching tasks' : 'Nothing here yet'));
      $('.card-list', col).replaceChildren(...items);
    });
  }

  function render() {
    renderTabs();
    renderHead();
    renderFilterOptions();
    renderBoard();
  }

  function focusCard(id, flash) {
    const card = $(`.card[data-id="${CSS.escape(id)}"]`);
    if (!card) return;
    card.focus();
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (flash) { card.classList.remove('just-moved'); void card.offsetWidth; card.classList.add('just-moved'); }
  }

  /* ---------- Toast ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(message, action, { sticky = false } = {}) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(make('span', '', message));
    if (action) {
      const b = make('button', '', action.label);
      b.type = 'button';
      b.addEventListener('click', () => { action.run(); hideToast(); });
      toastEl.append(b);
    }
    requestAnimationFrame(() => toastEl.classList.add('is-visible'));
    if (!sticky) toastTimer = setTimeout(hideToast, action ? 7000 : 3500);
  }
  function hideToast() {
    toastEl.classList.remove('is-visible');
    setTimeout(() => { if (!toastEl.classList.contains('is-visible')) toastEl.replaceChildren(); }, 300);
  }

  /* ---------- Dialog helpers ---------- */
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

  /* ---------- Task editor ---------- */
  const taskDialog = $('#task-dialog');
  const taskForm = $('#task-form');
  const subtaskInput = $('#subtask-input');
  const labelInput = $('#label-input');
  let editingId = null;
  let returnFocusId = null;
  let draftSubtasks = [];
  let draftLabels = new Set();
  let openedWith = null; // the editor's values when it opened, to tell what the user changed
  taskForm.elements.status.replaceChildren(...STATUSES.map((s) => new Option(s.name, s.id)));

  function renderLabelOptions() {
    const box = $('#label-options');
    if (!state.labels.length) { box.replaceChildren(make('p', 'muted-text', 'No labels yet. Add one below.')); return; }
    box.replaceChildren(...state.labels.map((l) => {
      const label = make('label', 'label-toggle');
      const input = make('input');
      input.type = 'checkbox';
      input.value = l.id;
      input.checked = draftLabels.has(l.id);
      input.addEventListener('change', () => { if (input.checked) draftLabels.add(l.id); else draftLabels.delete(l.id); });
      label.append(input, labelChip(l));
      return label;
    }));
  }

  function updateSubtaskCount() {
    const done = draftSubtasks.filter((s) => s.done).length;
    $('#subtask-count').textContent = draftSubtasks.length ? `(${done}/${draftSubtasks.length})` : '';
  }

  function renderSubtasks() {
    updateSubtaskCount();
    $('#subtask-list').replaceChildren(...draftSubtasks.map((s) => {
      const li = make('li', 'subtask');
      const label = make('label');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = s.done;
      box.addEventListener('change', () => { s.done = box.checked; updateSubtaskCount(); });
      label.append(box, make('span', 'subtask-text', s.text));
      const remove = make('button', 'icon-btn', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove subtask: ${s.text}`);
      remove.addEventListener('click', () => {
        draftSubtasks = draftSubtasks.filter((x) => x !== s);
        renderSubtasks();
        subtaskInput.focus();
      });
      li.append(label, remove);
      return li;
    }));
  }

  function addSubtask() {
    const text = subtaskInput.value.trim().slice(0, LIMITS.subtask);
    if (!text) return;
    if (draftSubtasks.length >= LIMITS.subtasks) { toast(`A task can have up to ${LIMITS.subtasks} subtasks.`); return; }
    draftSubtasks.push({ id: uid(), text, done: false });
    subtaskInput.value = '';
    renderSubtasks();
    subtaskInput.focus();
  }
  $('#subtask-add').addEventListener('click', addSubtask);
  subtaskInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSubtask(); } });

  function addLabel() {
    const name = labelInput.value.trim().slice(0, LIMITS.label);
    if (!name) return;
    let label = state.labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
    if (!label) {
      if (state.labels.length >= LIMITS.labels) { toast(`You can have up to ${LIMITS.labels} labels.`); return; }
      label = { id: uid(), name, color: LABEL_COLORS[state.labels.length % LABEL_COLORS.length] };
      state.labels.push(label);
      save();
      renderFilterOptions();
    }
    draftLabels.add(label.id);
    labelInput.value = '';
    renderLabelOptions();
    labelInput.focus();
  }
  $('#label-add').addEventListener('click', addLabel);
  labelInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLabel(); } });

  function readTaskForm() {
    const f = taskForm.elements;
    return {
      title: f.title.value.trim().slice(0, LIMITS.title),
      description: f.description.value.trim().slice(0, LIMITS.description),
      priority: Object.hasOwn(PRIORITIES, f.priority.value) ? f.priority.value : 'medium',
      assignee: f.assignee.value.trim().slice(0, LIMITS.assignee),
      due: isDateStr(f.due.value) ? f.due.value : null,
      labels: [...draftLabels],
      subtasks: draftSubtasks.map((s) => ({ ...s })),
      status: f.status.value,
    };
  }

  function openTask(id, status = 'todo') {
    const t = id ? taskById(id) : null;
    editingId = t ? t.id : null;
    returnFocusId = editingId;
    draftSubtasks = (t?.subtasks ?? []).map((s) => ({ ...s }));
    draftLabels = new Set(t?.labels ?? []);
    $('#task-dialog-title').textContent = t ? 'Edit task' : 'New task';
    const f = taskForm.elements;
    f.title.value = t?.title ?? '';
    f.description.value = t?.description ?? '';
    f.status.value = t?.status ?? status;
    f.priority.value = t?.priority ?? 'medium';
    f.assignee.value = t?.assignee ?? '';
    f.due.value = t?.due ?? '';
    subtaskInput.value = '';
    labelInput.value = '';
    $('#task-delete').hidden = !t;
    renderLabelOptions();
    renderSubtasks();
    openedWith = readTaskForm();
    taskDialog.showModal();
    f.title.focus();
  }

  taskForm.addEventListener('submit', (e) => {
    const f = taskForm.elements;
    const title = f.title.value.trim();
    if (!title) { e.preventDefault(); f.title.value = ''; f.title.reportValidity(); return; }
    if (subtaskInput.value.trim()) addSubtask(); // don't lose a typed-but-not-added subtask
    const { status, ...fields } = readTaskForm();
    fields.labels = fields.labels.filter(labelById);
    let message = 'Task added';
    let task = editingId && taskById(editingId);
    if (task) {
      // Save only what was changed here, so edits made in another tab since the editor opened are kept.
      const changed = Object.keys(fields).filter((k) => JSON.stringify(fields[k]) !== JSON.stringify(openedWith[k]));
      changed.forEach((k) => { task[k] = fields[k]; });
      if (status !== openedWith.status && task.status !== status) move(task, status, null);
      message = 'Task updated';
    } else {
      if (editingId) message = 'This task was deleted in another tab, so it was saved as a new one';
      task = { id: uid(), projectId: state.activeProjectId, ...fields, status, order: 0, createdAt: Date.now() };
      state.tasks.push(task);
      move(task, status, null);
    }
    returnFocusId = task.id;
    save();
    render();
    toast(message);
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
    // Focus moves to the next card, then the previous one, then the column's Add button.
    const card = $(`.card[data-id="${CSS.escape(task.id)}"]`);
    const neighbour = [card?.nextElementSibling, card?.previousElementSibling].find((el) => el?.classList.contains('card'))?.dataset.id;
    const index = state.tasks.indexOf(task);
    state.tasks.splice(index, 1);
    save();
    render();
    if (neighbour) focusCard(neighbour);
    else $(`.add-task[data-status="${task.status}"]`)?.focus();
    toast(`Deleted "${task.title}"`, {
      label: 'Undo',
      run: () => {
        if (!state.projects.some((p) => p.id === task.projectId)) return;
        task.labels = task.labels.filter(labelById);
        state.tasks.splice(Math.min(index, state.tasks.length), 0, task);
        save();
        render();
        focusCard(task.id);
      },
    });
  }

  /* ---------- Project editor ---------- */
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
      Object.assign(state.projects.find((p) => p.id === editingProjectId), { name: name.slice(0, LIMITS.project), color });
    } else {
      const p = { id: uid(), name: name.slice(0, LIMITS.project), color };
      state.projects.push(p);
      state.activeProjectId = p.id;
      filterEls.form.reset();
    }
    save();
    render();
    toast(editingProjectId ? 'Project updated' : `Created "${name}"`);
  });

  /* ---------- Label manager ---------- */
  const labelsDialog = $('#labels-dialog');
  const labelsForm = $('#labels-form');
  let removedLabels = new Set();

  function openLabels() {
    removedLabels = new Set();
    const rows = $('#label-rows');
    if (!state.labels.length) rows.replaceChildren(make('li', 'muted-text', 'No labels yet. Add them from a task.'));
    else rows.replaceChildren(...state.labels.map((l) => {
      const li = make('li', 'label-row');
      li.dataset.id = l.id;
      const dot = make('span', 'label-dot');
      dot.style.setProperty('--label', l.color);
      const input = make('input');
      input.value = l.name;
      input.maxLength = LIMITS.label;
      input.required = true;
      input.setAttribute('aria-label', `Name for label ${l.name}`);
      const used = state.tasks.filter((t) => t.labels.includes(l.id)).length;
      const del = make('button', 'btn btn-ghost btn-small', 'Delete');
      del.type = 'button';
      del.setAttribute('aria-label', `Delete label ${l.name} (used on ${plural(used, 'task')})`);
      del.addEventListener('click', () => {
        removedLabels.add(l.id);
        li.remove();
        clearLabelErrors();
        $('#label-rows input')?.focus();
      });
      li.append(dot, input, make('span', 'label-uses', plural(used, 'task')), del);
      return li;
    }));
    labelsDialog.showModal();
  }

  // An error set on one row can be fixed by editing or deleting another, so clear them all.
  const clearLabelErrors = () => $$('.label-row input', labelsForm).forEach((input) => input.setCustomValidity(''));
  labelsForm.addEventListener('input', clearLabelErrors);

  labelsForm.addEventListener('submit', (e) => {
    const rows = $$('.label-row', labelsForm);
    const isRenamed = (row) => $('input', row).value.trim() !== labelById(row.dataset.id)?.name;
    const used = new Set();
    // Check unchanged names first, so a clash is reported on the label that was renamed.
    for (const row of [...rows].sort((x, y) => isRenamed(x) - isRenamed(y))) {
      const input = $('input', row);
      const name = input.value.trim().toLowerCase();
      if (!name || used.has(name)) {
        e.preventDefault();
        input.setCustomValidity(name ? 'Another label already has this name.' : 'Give this label a name.');
        input.reportValidity();
        return;
      }
      used.add(name);
    }
    rows.forEach((row) => {
      const label = labelById(row.dataset.id);
      const name = $('input', row).value.trim().slice(0, LIMITS.label);
      if (label && name) label.name = name;
    });
    if (removedLabels.size) {
      state.labels = state.labels.filter((l) => !removedLabels.has(l.id));
      state.tasks.forEach((t) => { t.labels = t.labels.filter((id) => !removedLabels.has(id)); });
    }
    save();
    render();
    toast(removedLabels.size ? `Labels saved, ${plural(removedLabels.size, 'label')} deleted` : 'Labels saved');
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
    if (action === 'labels') openLabels();
    if (action === 'export') exportData();
    if (action === 'import') $('#import-file').click();
    if (action === 'reset') {
      if (await confirmBox('Reset to sample data?', 'This replaces all your projects and tasks with the sample board. Export a backup first if you want to keep them.', 'Reset')) {
        state = sampleData(today());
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
      if (await confirmBox(`Delete "${p.name}"?`, `This deletes the project and its ${plural(count, 'task')}. It can't be undone.`, 'Delete project')) {
        state.tasks = state.tasks.filter((t) => t.projectId !== p.id);
        state.projects = state.projects.filter((x) => x.id !== p.id);
        state.activeProjectId = state.projects[0].id;
        save();
        render();
        toast(`Deleted "${p.name}"`);
      }
    }
  });

  function downloadFile(text, filename, type) {
    const blob = new Blob([text], { type });
    const a = make('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function exportData() {
    downloadFile(JSON.stringify(state, null, 2), `taskflow-backup-${today()}.json`, 'application/json');
    toast('Backup downloaded');
  }

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data = null;
    try { data = file.size < 5_000_000 ? normalize(JSON.parse(await file.text())) : null; } catch { data = null; }
    if (!data) { toast("That file isn't a TaskFlow backup."); return; }
    if (await confirmBox('Import this backup?', `It has ${plural(data.projects.length, 'project')} and ${plural(data.tasks.length, 'task')}, and will replace everything on your board now.`, 'Import')) {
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
      move(task, STATUSES[next].id, null);
      announceMove(task);
    } else {
      const visible = $$('.card', card.parentElement).map((c) => c.dataset.id);
      const i = visible.indexOf(task.id);
      if (e.key === 'ArrowUp' && i > 0) move(task, task.status, visible[i - 1]);
      else if (e.key === 'ArrowDown' && i < visible.length - 1) move(task, task.status, visible[i + 2] ?? null);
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
      drag.timer = setTimeout(startDrag, LONG_PRESS_MS);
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
      else if (p.type !== 'mouse' && dist > TOUCH_SLOP) endDrag(); // moved before the long press: it's a scroll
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
    const speed = (d) => Math.min(20, Math.round(Math.max(0, edge - d) / 3));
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
    // Browsers batch fast pointer moves, so the last move can arrive late or not at all.
    // Place the card where the pointer was actually released.
    drag.pending.x = e.clientX;
    drag.pending.y = e.clientY;
    updateDrag();
    const status = drag.placeholder.parentElement?.closest('.column')?.dataset.status;
    let next = drag.placeholder.nextElementSibling;
    while (next && !(next.classList.contains('card') && !next.classList.contains('is-dragging'))) next = next.nextElementSibling;
    const task = taskById(drag.pending.id);
    const from = drag.fromStatus;
    endDrag();
    // The click that follows a drop must not open the editor.
    drag.suppressClick = true;
    setTimeout(() => { drag.suppressClick = false; }, 0);
    if (!task || !status) { render(); return; }
    move(task, status, next?.dataset.id ?? null);
    save();
    render();
    if (status !== from) announceMove(task);
    $(`.card[data-id="${CSS.escape(task.id)}"]`)?.classList.add('just-moved');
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
    if (e.key === THEME_KEY) { applyTheme(THEMES.includes(e.newValue) ? e.newValue : 'system'); return; }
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
  if (!keepStored) save();
  if (unreadable !== null) {
    toast("Your saved board couldn't be read, so this is the sample board. You can download the old data.", {
      label: 'Download',
      run: () => downloadFile(unreadable, `taskflow-unreadable-${today()}.txt`, 'text/plain'),
    }, { sticky: true });
  }
})();
