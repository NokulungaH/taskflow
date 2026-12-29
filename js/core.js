/* TaskFlow core: pure logic with no DOM access, shared by the app (window.TaskFlowCore)
   and the unit tests (require('./js/core.js')). */
(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.TaskFlowCore = core;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const STATUSES = [
    { id: 'todo', name: 'To do' },
    { id: 'doing', name: 'In progress' },
    { id: 'review', name: 'Review' },
    { id: 'done', name: 'Done' },
  ];
  const PRIORITIES = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' };
  const COLORS = ['#5b4cdb', '#0f8b8d', '#e0712c', '#d6336c', '#2f9e44', '#1c7ed6'];
  const LABEL_COLORS = ['#7c3aed', '#0e7490', '#c2410c', '#be123c', '#15803d', '#1d4ed8', '#a21caf', '#a16207'];
  const LIMITS = { title: 140, description: 2000, assignee: 40, project: 60, label: 24, subtask: 120, subtasks: 50, labels: 30 };
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const STATUS_IDS = STATUSES.map((s) => s.id);

  const pad = (n) => String(n).padStart(2, '0');
  const uid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

  /* ---------- Dates: 'YYYY-MM-DD' strings, compared as calendar days ---------- */
  const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dayNumber = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);
  // A real calendar day: rejects well-formed but impossible dates such as 2027-02-31.
  function isDateStr(v) {
    if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
    const d = new Date(dayNumber(v) * 86400000);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }
  function addDays(dateStr, n) {
    const d = new Date(dayNumber(dateStr) * 86400000);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function shortDate(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  function dueInfo(task, today) {
    if (!task.due) return null;
    const diff = daysBetween(today, task.due);
    const date = shortDate(task.due);
    if (task.status === 'done') return { kind: 'done', text: date, long: `done, due date ${date}` };
    if (diff < 0) return { kind: 'overdue', text: `Overdue ${-diff}d`, long: `overdue by ${-diff} day${diff === -1 ? '' : 's'}` };
    if (diff === 0) return { kind: 'today', text: 'Due today', long: 'due today' };
    if (diff === 1) return { kind: 'soon', text: 'Tomorrow', long: 'due tomorrow' };
    if (diff <= 7) return { kind: 'soon', text: `In ${diff}d`, long: `due in ${diff} days` };
    return { kind: 'later', text: date, long: `due ${date}` };
  }

  /* ---------- Cleaning untrusted data (storage, imports) ---------- */
  const cleanText = (v, max) => String(v ?? '').trim().slice(0, max);

  function normalize(raw, makeId = uid) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.projects) || !Array.isArray(raw.tasks)) return null;

    const seenProjects = new Set();
    const projects = raw.projects
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.name.trim() && !seenProjects.has(p.id) && seenProjects.add(p.id))
      .map((p) => ({ id: p.id, name: cleanText(p.name, LIMITS.project), color: COLORS.includes(p.color) ? p.color : COLORS[0] }));
    if (!projects.length) projects.push({ id: makeId(), name: 'My project', color: COLORS[0] });
    const projectIds = new Set(projects.map((p) => p.id));

    const seenLabels = new Set();
    const labels = (Array.isArray(raw.labels) ? raw.labels : [])
      .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && l.name.trim() && !seenLabels.has(l.id) && seenLabels.add(l.id))
      .slice(0, LIMITS.labels)
      .map((l) => ({ id: l.id, name: cleanText(l.name, LIMITS.label), color: LABEL_COLORS.includes(l.color) ? l.color : LABEL_COLORS[0] }));
    const labelIds = new Set(labels.map((l) => l.id));

    // Two tasks must never share an id, or editing one would change the other.
    const seenTasks = new Set();
    const uniqueTaskId = (id) => {
      const unique = seenTasks.has(id) ? makeId() : id;
      seenTasks.add(unique);
      return unique;
    };
    const tasks = raw.tasks
      .filter((t) => t && typeof t.id === 'string' && projectIds.has(t.projectId) && typeof t.title === 'string' && t.title.trim())
      .map((t) => ({
        id: uniqueTaskId(t.id),
        projectId: t.projectId,
        title: cleanText(t.title, LIMITS.title),
        description: String(t.description ?? '').slice(0, LIMITS.description),
        assignee: cleanText(t.assignee, LIMITS.assignee),
        priority: Object.hasOwn(PRIORITIES, t.priority) ? t.priority : 'medium',
        status: STATUS_IDS.includes(t.status) ? t.status : 'todo',
        due: isDateStr(t.due) ? t.due : null,
        order: Number.isFinite(t.order) ? t.order : 0,
        labels: [...new Set((Array.isArray(t.labels) ? t.labels : []).filter((id) => labelIds.has(id)))],
        subtasks: (Array.isArray(t.subtasks) ? t.subtasks : [])
          .filter((s) => s && typeof s.text === 'string' && s.text.trim())
          .slice(0, LIMITS.subtasks)
          .map((s) => ({ id: typeof s.id === 'string' ? s.id : makeId(), text: cleanText(s.text, LIMITS.subtask), done: s.done === true })),
        createdAt: Number(t.createdAt) || Date.now(),
      }));

    const activeProjectId = projectIds.has(raw.activeProjectId) ? raw.activeProjectId : projects[0].id;
    return { version: 2, activeProjectId, projects, labels, tasks };
  }

  /* ---------- Ordering ---------- */
  const byOrder = (a, b) => a.order - b.order;
  const columnOf = (tasks, projectId, status) => tasks.filter((t) => t.projectId === projectId && t.status === status).sort(byOrder);

  // Put `task` into `status`, just before `beforeId` (or at the end). Only `task` changes,
  // unless neighbouring orders have got too close, when the column is renumbered.
  function placeTask(tasks, task, status, beforeId = null) {
    const list = columnOf(tasks, task.projectId, status).filter((t) => t.id !== task.id);
    let idx = beforeId ? list.findIndex((t) => t.id === beforeId) : list.length;
    if (idx < 0) idx = list.length;
    const prev = list[idx - 1], next = list[idx];
    task.status = status;
    if (prev && next) task.order = (prev.order + next.order) / 2;
    else if (prev) task.order = prev.order + 1;
    else if (next) task.order = next.order - 1;
    else task.order = 0;
    if (prev && next && next.order - prev.order < 1e-6) {
      [...list.slice(0, idx), task, ...list.slice(idx)].forEach((t, i) => { t.order = i; });
    }
    return task;
  }

  /* ---------- Filters and stats ---------- */
  function matchesFilters(task, filters, labels = []) {
    const q = (filters.search || '').trim().toLowerCase();
    if (q) {
      const labelNames = labels.filter((l) => task.labels.includes(l.id)).map((l) => l.name);
      const haystack = [task.title, task.description, task.assignee, ...labelNames, ...task.subtasks.map((s) => s.text)].join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    if (filters.assignee === '__none') { if (task.assignee) return false; }
    else if (filters.assignee && task.assignee !== filters.assignee) return false;
    if (filters.priority && task.priority !== filters.priority) return false;
    if (filters.label && !task.labels.includes(filters.label)) return false;
    return true;
  }

  function projectStats(tasks, today) {
    const done = tasks.filter((t) => t.status === 'done').length;
    const open = tasks.filter((t) => t.status !== 'done' && t.due);
    return {
      total: tasks.length,
      done,
      pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      overdue: open.filter((t) => daysBetween(today, t.due) < 0).length,
      dueSoon: open.filter((t) => { const d = daysBetween(today, t.due); return d >= 0 && d <= 7; }).length,
    };
  }

  const subtaskProgress = (task) => ({ done: task.subtasks.filter((s) => s.done).length, total: task.subtasks.length });

  /* ---------- Sample board ---------- */
  function sampleData(today, makeId = uid) {
    const web = makeId(), home = makeId();
    const L = { design: makeId(), bug: makeId(), content: makeId(), dev: makeId(), admin: makeId() };
    let order = 0;
    const sub = (...items) => items.map(([text, done]) => ({ id: makeId(), text, done: Boolean(done) }));
    const t = (projectId, title, status, priority, assignee, dueIn, extra = {}) => ({
      id: makeId(), projectId, title, description: '', status, priority, assignee,
      due: dueIn === null ? null : addDays(today, dueIn), order: order++, labels: [], subtasks: [], createdAt: Date.now(), ...extra,
    });
    return {
      version: 2,
      activeProjectId: web,
      projects: [
        { id: web, name: 'Website relaunch (sample)', color: COLORS[0] },
        { id: home, name: 'Moving house (sample)', color: COLORS[1] },
      ],
      labels: [
        { id: L.design, name: 'Design', color: LABEL_COLORS[0] },
        { id: L.bug, name: 'Bug', color: LABEL_COLORS[3] },
        { id: L.content, name: 'Content', color: LABEL_COLORS[2] },
        { id: L.dev, name: 'Dev', color: LABEL_COLORS[5] },
        { id: L.admin, name: 'Admin', color: LABEL_COLORS[4] },
      ],
      tasks: [
        t(web, 'Write homepage copy', 'todo', 'high', 'Thandi', 3, {
          description: 'Headline, three benefits and a clear call to action.', labels: [L.content],
          subtasks: sub(['Headline'], ['Three benefits'], ['Call to action']),
        }),
        t(web, 'Collect client logos', 'todo', 'low', '', 10, { labels: [L.content] }),
        t(web, 'Set up analytics', 'todo', 'medium', 'Sipho', null, { labels: [L.dev] }),
        t(web, 'Fix mobile menu focus trap', 'doing', 'urgent', 'Ayesha', -1, {
          description: 'Focus escapes the menu when tabbing past the last link.', labels: [L.bug, L.dev],
          subtasks: sub(['Reproduce on iPhone and Android', true], ['Trap focus inside the open menu'], ['Close on Escape']),
        }),
        t(web, 'Design pricing section', 'doing', 'high', 'Thandi', 1, { labels: [L.design] }),
        t(web, 'Compress hero images', 'review', 'medium', 'Sipho', 0, {
          description: 'Target under 200 KB each, WebP.', labels: [L.dev],
          subtasks: sub(['Export WebP', true], ['Check on slow 3G', true]),
        }),
        t(web, 'Choose colour palette', 'done', 'medium', 'Thandi', -4, { labels: [L.design] }),
        t(web, 'Agree on sitemap', 'done', 'low', 'Ayesha', -6),
        t(home, 'Book moving truck', 'todo', 'urgent', 'You', 2, { labels: [L.admin] }),
        t(home, 'Pack the kitchen', 'doing', 'medium', 'You', 5, {
          subtasks: sub(['Buy boxes', true], ['Wrap glasses'], ['Label every box']),
        }),
        t(home, 'Change address with the bank', 'todo', 'low', '', 14, { labels: [L.admin] }),
      ],
    };
  }

  return {
    STATUSES, PRIORITIES, COLORS, LABEL_COLORS, LIMITS,
    uid, toDateStr, isDateStr, addDays, daysBetween, shortDate, dueInfo,
    normalize, placeTask, columnOf, matchesFilters, projectStats, subtaskProgress, sampleData,
  };
});
