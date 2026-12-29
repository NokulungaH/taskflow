// Unit tests for js/core.js. Run with: node --test tests/unit/
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../js/core.js');

let seq = 0;
const ids = () => `id-${++seq}`;
const TODAY = '2026-03-10';
const task = (over = {}) => ({
  id: ids(), projectId: 'p1', title: 'Task', description: '', assignee: '', priority: 'medium',
  status: 'todo', due: null, order: 0, labels: [], subtasks: [], createdAt: 1, ...over,
});

describe('dates', () => {
  test('addDays crosses month, year and leap-day boundaries', () => {
    assert.equal(core.addDays('2026-01-31', 1), '2026-02-01');
    assert.equal(core.addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(core.addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(core.addDays('2026-03-01', -1), '2026-02-28');
  });

  test('daysBetween counts calendar days, ignoring clock changes', () => {
    assert.equal(core.daysBetween('2026-03-10', '2026-03-10'), 0);
    assert.equal(core.daysBetween('2026-03-10', '2026-03-17'), 7);
    assert.equal(core.daysBetween('2026-03-10', '2026-03-03'), -7);
    assert.equal(core.daysBetween('2026-03-28', '2026-03-30'), 2); // across a European DST change
  });

  test('toDateStr uses the local calendar date', () => {
    assert.equal(core.toDateStr(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  });
});

describe('dueInfo', () => {
  const kind = (due, status = 'todo') => core.dueInfo(task({ due, status }), TODAY);

  test('no due date gives no badge', () => assert.equal(core.dueInfo(task(), TODAY), null));
  test('overdue, with singular and plural wording', () => {
    assert.deepEqual([kind('2026-03-09').kind, kind('2026-03-09').text, kind('2026-03-09').long], ['overdue', 'Overdue 1d', 'overdue by 1 day']);
    assert.equal(kind('2026-03-07').long, 'overdue by 3 days');
  });
  test('today, tomorrow and the next 7 days', () => {
    assert.equal(kind('2026-03-10').text, 'Due today');
    assert.equal(kind('2026-03-11').text, 'Tomorrow');
    assert.equal(kind('2026-03-17').text, 'In 7d');
    assert.equal(kind('2026-03-17').kind, 'soon');
  });
  test('more than 7 days away shows the date', () => {
    const info = kind('2026-03-18');
    assert.equal(info.kind, 'later');
    assert.match(info.text, /18.*Mar/);
  });
  test('done tasks are never overdue', () => {
    assert.equal(kind('2026-01-01', 'done').kind, 'done');
  });
});

describe('placeTask', () => {
  const column = (tasks, status) => core.columnOf(tasks, 'p1', status).map((t) => t.title);

  test('appends to the end of a column by default', () => {
    const a = task({ title: 'A', order: 0 }), b = task({ title: 'B', order: 1 }), c = task({ title: 'C', status: 'doing' });
    const tasks = [a, b, c];
    core.placeTask(tasks, c, 'todo');
    assert.deepEqual(column(tasks, 'todo'), ['A', 'B', 'C']);
    assert.equal(c.status, 'todo');
  });

  test('inserts before a given card and only changes the moved card', () => {
    const a = task({ title: 'A', order: 0 }), b = task({ title: 'B', order: 1 }), c = task({ title: 'C', order: 2 });
    const tasks = [a, b, c];
    core.placeTask(tasks, c, 'todo', b.id);
    assert.deepEqual(column(tasks, 'todo'), ['A', 'C', 'B']);
    assert.deepEqual([a.order, b.order], [0, 1]);
  });

  test('moves to the top of a column', () => {
    const a = task({ title: 'A', order: 5 }), b = task({ title: 'B', status: 'done' });
    const tasks = [a, b];
    core.placeTask(tasks, b, 'todo', a.id);
    assert.deepEqual(column(tasks, 'todo'), ['B', 'A']);
  });

  test('into an empty column', () => {
    const a = task({ title: 'A' });
    core.placeTask([a], a, 'review');
    assert.equal(a.status, 'review');
    assert.equal(a.order, 0);
  });

  test('renumbers the column when orders get too close', () => {
    const a = task({ title: 'A', order: 1 }), b = task({ title: 'B', order: 1 + 1e-9 }), c = task({ title: 'C', status: 'doing' });
    const tasks = [a, b, c];
    core.placeTask(tasks, c, 'todo', b.id);
    assert.deepEqual(column(tasks, 'todo'), ['A', 'C', 'B']);
    assert.deepEqual([a.order, c.order, b.order], [0, 1, 2]);
  });

  test('stays stable over many inserts in the same gap', () => {
    const first = task({ title: 'first', order: 0 }), last = task({ title: 'last', order: 1 });
    const tasks = [first, last];
    for (let i = 0; i < 100; i++) {
      const t = task({ title: `n${i}`, status: 'doing' });
      tasks.push(t);
      core.placeTask(tasks, t, 'todo', last.id);
    }
    const titles = column(tasks, 'todo');
    assert.equal(titles[0], 'first');
    assert.equal(titles.at(-1), 'last');
    assert.equal(titles[100], 'n99');
  });

  test('ignores tasks in other projects', () => {
    const other = task({ title: 'X', projectId: 'p2', order: 0 }), a = task({ title: 'A', status: 'doing' });
    core.placeTask([other, a], a, 'todo');
    assert.equal(a.order, 0);
  });
});

describe('normalize', () => {
  const base = () => ({
    activeProjectId: 'p1',
    projects: [{ id: 'p1', name: 'One', color: '#5b4cdb' }],
    labels: [{ id: 'l1', name: 'Bug', color: core.LABEL_COLORS[3] }],
    tasks: [task({ id: 't1', title: 'Hello', labels: ['l1'] })],
  });

  test('rejects things that are not a board', () => {
    for (const bad of [null, undefined, 42, 'x', [], {}, { projects: [] }, { tasks: [] }, { projects: {}, tasks: [] }]) {
      assert.equal(core.normalize(bad, ids), null, JSON.stringify(bad));
    }
  });

  test('keeps valid data', () => {
    const out = core.normalize(base(), ids);
    assert.equal(out.tasks.length, 1);
    assert.deepEqual(out.tasks[0].labels, ['l1']);
    assert.equal(out.labels[0].name, 'Bug');
  });

  test('drops tasks with no title or an unknown project', () => {
    const raw = base();
    raw.tasks.push(task({ title: '   ' }), task({ projectId: 'nope' }), null, 'junk');
    assert.equal(core.normalize(raw, ids).tasks.length, 1);
  });

  test('repairs bad field values', () => {
    const raw = base();
    raw.tasks = [task({ title: `  ${'x'.repeat(500)}  `, priority: 'mega', status: 'archived', due: '10/03/2026', order: 'first', assignee: 7 })];
    const [t] = core.normalize(raw, ids).tasks;
    assert.equal(t.title.length, core.LIMITS.title);
    assert.equal(t.priority, 'medium');
    assert.equal(t.status, 'todo');
    assert.equal(t.due, null);
    assert.equal(t.order, 0);
    assert.equal(t.assignee, '7');
  });

  test('drops impossible due dates', () => {
    const raw = base();
    raw.tasks = ['2027-02-31', '2027-13-01', '2027-00-10', '2027-02-28', '2028-02-29'].map((due) => task({ due }));
    assert.deepEqual(core.normalize(raw, ids).tasks.map((t) => t.due), [null, null, null, '2027-02-28', '2028-02-29']);
  });

  test('gives repeated task ids a new id and drops repeated projects', () => {
    const raw = base();
    raw.projects.push({ id: 'p1', name: 'Copy', color: '#5b4cdb' });
    raw.tasks = [task({ id: 'same', title: 'First' }), task({ id: 'same', title: 'Second' })];
    const out = core.normalize(raw, ids);
    assert.deepEqual(out.projects.map((p) => p.name), ['One']);
    assert.deepEqual(out.tasks.map((t) => t.title), ['First', 'Second']);
    assert.equal(out.tasks[0].id, 'same');
    assert.notEqual(out.tasks[1].id, 'same');
  });

  test('removes unknown and duplicate label ids', () => {
    const raw = base();
    raw.tasks[0].labels = ['l1', 'l1', 'ghost', 5];
    assert.deepEqual(core.normalize(raw, ids).tasks[0].labels, ['l1']);
  });

  test('cleans subtasks and caps how many there are', () => {
    const raw = base();
    raw.tasks[0].subtasks = [{ text: ' Ok ', done: 'yes' }, { text: '' }, null, { id: 's9', text: 'Done', done: true },
      ...Array.from({ length: 80 }, (_, i) => ({ text: `s${i}` }))];
    const subs = core.normalize(raw, ids).tasks[0].subtasks;
    assert.equal(subs.length, core.LIMITS.subtasks);
    assert.deepEqual(subs[0], { id: subs[0].id, text: 'Ok', done: false });
    assert.deepEqual(subs[1], { id: 's9', text: 'Done', done: true });
  });

  test('upgrades boards saved before labels and subtasks existed', () => {
    const raw = base();
    delete raw.labels;
    delete raw.tasks[0].labels;
    delete raw.tasks[0].subtasks;
    const out = core.normalize(raw, ids);
    assert.deepEqual(out.labels, []);
    assert.deepEqual(out.tasks[0].labels, []);
    assert.deepEqual(out.tasks[0].subtasks, []);
  });

  test('creates a project when there are none, and fixes the active project', () => {
    const out = core.normalize({ projects: [], tasks: [], activeProjectId: 'gone' }, ids);
    assert.equal(out.projects.length, 1);
    assert.equal(out.activeProjectId, out.projects[0].id);
  });

  test('replaces unknown colours', () => {
    const raw = base();
    raw.projects[0].color = 'red; background:url(x)';
    raw.labels[0].color = 'javascript:alert(1)';
    const out = core.normalize(raw, ids);
    assert.equal(out.projects[0].color, core.COLORS[0]);
    assert.equal(out.labels[0].color, core.LABEL_COLORS[0]);
  });

  test('does not change the input', () => {
    const raw = base();
    const before = JSON.stringify(raw);
    core.normalize(raw, ids);
    assert.equal(JSON.stringify(raw), before);
  });
});

describe('matchesFilters', () => {
  const labels = [{ id: 'l1', name: 'Design', color: '#000' }];
  const t = task({ title: 'Homepage', description: 'Hero copy', assignee: 'Thandi', priority: 'high', labels: ['l1'], subtasks: [{ id: 's', text: 'Write headline', done: false }] });
  const m = (filters) => core.matchesFilters(t, filters, labels);

  test('empty filters match everything', () => assert.ok(m({})));
  test('search covers title, description, assignee, labels and subtasks, ignoring case', () => {
    for (const q of ['homepage', 'HERO', 'thandi', 'design', 'headline']) assert.ok(m({ search: q }), q);
    assert.ok(!m({ search: 'footer' }));
  });
  test('assignee, including unassigned', () => {
    assert.ok(m({ assignee: 'Thandi' }));
    assert.ok(!m({ assignee: 'Sipho' }));
    assert.ok(!m({ assignee: '__none' }));
    assert.ok(core.matchesFilters(task(), { assignee: '__none' }, labels));
  });
  test('priority and label', () => {
    assert.ok(m({ priority: 'high', label: 'l1' }));
    assert.ok(!m({ priority: 'low' }));
    assert.ok(!m({ label: 'l2' }));
  });
});

describe('projectStats and subtaskProgress', () => {
  test('counts done, overdue and due-soon tasks', () => {
    const tasks = [
      task({ status: 'done', due: '2026-03-01' }), // done: never overdue
      task({ due: '2026-03-09' }), // overdue
      task({ due: '2026-03-10' }), // today
      task({ due: '2026-03-17' }), // in 7 days
      task({ due: '2026-03-18' }), // later
      task(), // no date
    ];
    assert.deepEqual(core.projectStats(tasks, TODAY), { total: 6, done: 1, pct: 17, overdue: 1, dueSoon: 2 });
  });
  test('an empty project is 0%', () => {
    assert.deepEqual(core.projectStats([], TODAY), { total: 0, done: 0, pct: 0, overdue: 0, dueSoon: 0 });
  });
  test('subtask progress', () => {
    const t = task({ subtasks: [{ done: true }, { done: false }, { done: true }] });
    assert.deepEqual(core.subtaskProgress(t), { done: 2, total: 3 });
  });
});

describe('sampleData', () => {
  test('is a valid board that survives normalize unchanged', () => {
    const sample = core.sampleData(TODAY, ids);
    const out = core.normalize(JSON.parse(JSON.stringify(sample)), ids);
    assert.deepEqual(out, JSON.parse(JSON.stringify(sample)));
  });
  test('uses dates relative to today and only known labels', () => {
    const sample = core.sampleData(TODAY, ids);
    const labelIds = new Set(sample.labels.map((l) => l.id));
    assert.ok(sample.tasks.every((t) => t.labels.every((id) => labelIds.has(id))));
    assert.ok(sample.tasks.some((t) => t.due === TODAY));
    assert.ok(sample.projects.every((p) => p.name.includes('(sample)')));
  });
});
