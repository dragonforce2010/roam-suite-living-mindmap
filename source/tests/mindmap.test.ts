import assert from 'node:assert/strict';
import test from 'node:test';
import { createWrites } from '../packages/core/src/v2/writes.ts';
import type { ChangeRecord } from '../packages/core/src/v2/model.ts';
import { fakeGraph } from './fixtures/fake-graph.ts';
import { deletionOrder, finishEdit, fromPull, layout, neighbour, plain, printable, rootLabel, startEdit, toMarkdown, toOpml, visible, within } from '../packages/mindmap/src/model.ts';

const pull = { ':block/uid': 'root00001', ':block/string': 'Plan {{mindmap}}', ':block/children': [
  { ':block/uid': 'b00000002', ':block/string': 'Design', ':block/order': 1, ':block/children': [{ ':block/uid': 'c00000001', ':block/string': 'Screens', ':block/order': 0 }] },
  { ':block/uid': 'b00000001', ':block/string': 'Research', ':block/order': 0, ':block/children': [
    { ':block/uid': 'c00000002', ':block/string': 'Interviews', ':block/order': 0 }, { ':block/uid': 'c00000003', ':block/string': 'Review', ':block/order': 1 }] },
] };
const tree = fromPull(pull);
const size = () => ({ w: 100, h: 30 });

test('pull order is respected and the component is removed from the root label', () => {
  assert.deepEqual(tree.children.map(c => c.text), ['Research', 'Design']);
  assert.equal(rootLabel(tree.text), 'Plan');
});

test('right layout puts depth in columns and centres parents on their children', () => {
  const l = layout(tree, size);
  const [root, research, design, interviews, review] = ['root00001', 'b00000001', 'b00000002', 'c00000002', 'c00000003'].map(u => l.nodes.get(u)!);
  assert.equal(root.x, 0);
  assert.equal(research.x, 148);
  assert.equal(interviews.x, 296);
  assert.ok(research.y < design.y, 'siblings keep order top to bottom');
  assert.equal(research.y + research.h / 2, (interviews.y + review.y + review.h) / 2, 'parent centred on its children');
  assert.equal(l.links.length, 5);
  for (const p of l.nodes.values()) assert.ok(p.x >= 0 && p.y >= 0);
});

test('balanced layout sends children to both sides', () => {
  const l = layout(tree, size, 'balanced');
  const sides = tree.children.map(c => l.nodes.get(c.uid)!.side);
  assert.deepEqual(new Set(sides), new Set([1, -1]));
  const root = l.nodes.get('root00001')!, left = l.nodes.get(tree.children.find(c => l.nodes.get(c.uid)!.side === -1)!.uid)!;
  assert.ok(left.x + left.w <= root.x, 'left branch sits left of the root');
});

test('collapsed nodes hide their subtree from layout only', () => {
  const v = visible(tree, new Set(['b00000001']));
  assert.equal(v.children[0].children.length, 0);
  assert.equal(tree.children[0].children.length, 2);
  assert.equal(layout(v, size).nodes.size, 4);
});

test('arrow keys move outward, back to the parent and among siblings', () => {
  const l = layout(tree, size);
  assert.equal(neighbour(tree, l, 'root00001', 'ArrowRight'), 'b00000001');
  assert.equal(neighbour(tree, l, 'b00000001', 'ArrowRight'), 'c00000002');
  assert.equal(neighbour(tree, l, 'c00000002', 'ArrowLeft'), 'b00000001');
  assert.equal(neighbour(tree, l, 'b00000001', 'ArrowDown'), 'b00000002');
  assert.equal(neighbour(tree, l, 'b00000002', 'ArrowDown'), 'b00000002');
});

test('a node cannot be dropped into its own subtree', () => {
  assert.equal(within(tree, 'b00000001', 'c00000003'), true);
  assert.equal(within(tree, 'b00000001', 'b00000002'), false);
});

test('exports produce readable Markdown and valid OPML', () => {
  const t = fromPull({ ':block/uid': 'r', ':block/string': 'A & B', ':block/children': [{ ':block/uid': 'x', ':block/string': '{{[[TODO]]}} Ship [[v2]] #launch', ':block/order': 0 }] });
  assert.equal(toMarkdown(t), '# A & B\n- {{[[TODO]]}} Ship [[v2]] #launch\n');
  assert.match(toOpml(t), /<outline text="☐ Ship v2 #launch"\/>/);
  assert.match(toOpml(t), /<title>A &amp; B<\/title>/);
  assert.equal(plain('[notes]([[Meeting]]) ((abcdefghi)) **bold** $$x^2$$'), 'notes ↗ bold x^2');
});

// (seen in Roam) a DONE checkbox printed as an empty gap in the PDF.
test('print turns task macros into glyphs that survive printing', () => {
  assert.equal(printable('{{[[TODO]]}} a {{[[DONE]]}} b {{TODO}}c'), '☐ a ☑ b ☐ c');
});

test('down layout stacks depth in rows and centres parents over their children', async () => {
  const { layout } = await import('../packages/mindmap/src/model.ts');
  const l = layout(tree, size, 'down');
  const [root, research, design, interviews, review] = ['root00001', 'b00000001', 'b00000002', 'c00000002', 'c00000003'].map(u => l.nodes.get(u)!);
  assert.ok(root.y < research.y && research.y < interviews.y, 'rows by depth');
  assert.equal(research.y, design.y);
  assert.ok(root.x + root.w / 2 > research.x && root.x + root.w / 2 < design.x + design.w, 'root centred over its branches');
  assert.ok(research.x + research.w <= design.x, 'siblings do not overlap');
  void interviews; void review;
  assert.ok(l.nodes.size === 6 && l.width > 0 && l.height > 0);
});

test('each first-level branch gets its own colour index, inherited by descendants', async () => {
  const { branchOf } = await import('../packages/mindmap/src/model.ts');
  const b = branchOf(tree);
  assert.equal(b.get('root00001'), -1);
  assert.equal(b.get('b00000001'), 0); assert.equal(b.get('c00000002'), 0); assert.equal(b.get('c00000003'), 0);
  assert.equal(b.get('b00000002'), 1); assert.equal(b.get('c00000001'), 1);
});

test('search finds nodes by readable text, case-insensitively, in outline order', async () => {
  const { search } = await import('../packages/mindmap/src/model.ts');
  const t = fromPull({ ':block/uid': 'r', ':block/string': 'Root', ':block/children': [{ ':block/uid': 'a', ':block/string': 'See [[Design Review]]', ':block/order': 0 }, { ':block/uid': 'b', ':block/string': 'design **system**', ':block/order': 1 }] });
  assert.deepEqual(search(t, 'design'), ['a', 'b']);
  assert.deepEqual(search(t, 'review'), ['a']);
  assert.deepEqual(search(t, ''), []);
});

test('Alt+arrow reorder moves within siblings and stops at the ends', async () => {
  const { reorderTarget } = await import('../packages/mindmap/src/model.ts');
  assert.deepEqual(reorderTarget(tree, 'c00000003', -1), { parent: 'b00000001', order: 0 });
  assert.deepEqual(reorderTarget(tree, 'c00000002', 1), { parent: 'b00000001', order: 2 });
  assert.equal(reorderTarget(tree, 'c00000002', -1), null);
  assert.equal(reorderTarget(tree, 'root00001', 1), null);
});

test('collapsed nodes follow Roam: closed blocks with children, never the root (seen in Roam: map and outline disagreed)', async () => {
  const { collapsedFromPull } = await import('../packages/mindmap/src/model.ts');
  const p = { ':block/uid': 'r', ':block/open': false, ':block/children': [
    { ':block/uid': 'a', ':block/open': false, ':block/order': 0, ':block/children': [{ ':block/uid': 'a1', ':block/order': 0 }] },
    { ':block/uid': 'b', ':block/open': false, ':block/order': 1 },
  ] };
  assert.deepEqual([...collapsedFromPull(p)], ['a']);
});

test('linked references become a two-level map: referencing pages, then their blocks', async () => {
  const { refsTree } = await import('../packages/mindmap/src/model.ts');
  const t = refsTree('Mia', [
    { page: 'Launch', pageUid: 'p1', block: { ':block/uid': 'x1', ':block/string': 'Owner [[Mia]]', ':block/order': 3 } },
    { page: 'Daily', pageUid: 'p2', block: { ':block/uid': 'x2', ':block/string': 'Call [[Mia]]', ':block/children': [{ ':block/uid': 'x3', ':block/string': 'agenda', ':block/order': 0 }] } },
    { page: 'Launch', pageUid: 'p1', block: { ':block/uid': 'x4', ':block/string': 'Mia reviews', ':block/order': 1 } },
  ]);
  assert.equal(t.text, 'Mia');
  assert.deepEqual(t.children.map(c => [c.uid, c.text, c.children.map(k => k.uid)]), [['page:p1', 'Launch', ['x1', 'x4']], ['page:p2', 'Daily', ['x2']]]);
  assert.equal(t.children[1].children[0].children[0].uid, 'x3');
});

test('focus shows one branch with its path for the breadcrumb', async () => {
  const { focusTree } = await import('../packages/mindmap/src/model.ts');
  const f = focusTree(tree, 'b00000001');
  assert.equal(f?.root.uid, 'b00000001');
  assert.deepEqual(f?.path.map(n => n.uid), ['root00001', 'b00000001']);
  assert.equal(focusTree(tree, 'nope'), null);
});

test('down layout lists leaf children in a column under their parent (seen in Roam: a wide page shrank to a strip)', async () => {
  const { layout } = await import('../packages/mindmap/src/model.ts');
  const l = layout(tree, size, 'down');
  const [research, interviews, review] = ['b00000001', 'c00000002', 'c00000003'].map(u => l.nodes.get(u)!);
  assert.equal(interviews.x, review.x, 'leaves share a column');
  assert.ok(review.y > interviews.y && interviews.y > research.y);
  assert.ok(l.nodes.get('c00000002')!.stacked);
  assert.ok(l.width < 4 * 100 + 3 * 20, 'narrower than a flat row of leaves');
});

test('print text: inline attributes read as labels, not raw "::" (seen in Roam PDF)', async () => {
  const { printText } = await import('../packages/mindmap/src/model.ts');
  assert.equal(printText('{{[[TODO]]}} Ship #design scheduled:: [[December 2nd, 2026]]'), '☐ Ship #design **scheduled:** [[December 2nd, 2026]]');
  assert.equal(printText('Owner:: [[Mia]]'), '**Owner:** [[Mia]]');
  assert.equal(printText('see `a:: b` and https://x.io/a::b'), 'see `a:: b` and https://x.io/a::b');
});

test('Markdown document export keeps headings, nesting and readable links', async () => {
  const { toMarkdownDoc } = await import('../packages/mindmap/src/model.ts');
  const doc = toMarkdownDoc('Launch', [
    { string: 'Research', heading: 1, children: [{ string: 'Interview [[Mia]] about **onboarding**', children: [] }] },
    { string: '{{[[DONE]]}} Ship', children: [] },
    { string: '| a | b |\n| --- | --- |\n| 1 | 2 |', children: [] },
  ]);
  assert.equal(doc, '# Launch\n\n## Research\n\n- Interview Mia about **onboarding**\n- [x] Ship\n-\n  | a | b |\n  | --- | --- |\n  | 1 | 2 |\n');
});

test('page count estimate uses paper height minus margins', async () => {
  const { pagesFor } = await import('../packages/mindmap/src/model.ts');
  assert.equal(pagesFor(0, 'A4', 18), 1);
  assert.equal(pagesFor(1700, 'A4', 18), 2);
  assert.equal(pagesFor(1700, 'Letter', 25), 2);
});

test('Markdown export drops component macros and continues soft line breaks under the bullet (seen in Roam export)', async () => {
  const { toMarkdownDoc } = await import('../packages/mindmap/src/model.ts');
  assert.equal(toMarkdownDoc('P', [{ string: 'Research {{mindmap}}', heading: 2, children: [] }, { string: '{{[[TODO]]}} Ship\nscheduled:: [[December 2nd, 2026]]', children: [] }]),
    '# P\n\n### Research\n\n- [ ] Ship\n  scheduled:: December 2nd, 2026\n');
});

// Review of Depot PR #1607.
test('moving or deleting a parent and its child together acts on the parent only', async () => {
  const { topmost } = await import('../packages/mindmap/src/model.ts');
  const n = (uid: string, ...children: any[]) => ({ uid, text: uid, children });
  const tree = n('root', n('a', n('a1', n('a11')), n('a2')), n('b'));
  assert.deepEqual(topmost(tree, ['a1', 'b', 'a', 'a11']), ['b', 'a']);
  assert.deepEqual(topmost(tree, ['a11', 'a2']), ['a11', 'a2']);
});

test('a table with uneven rows is shown as text instead of breaking the map', async () => {
  const { tableIn } = await import('../packages/mindmap/src/model.ts');
  assert.equal(tableIn('| a | b |\n|---|---|\n| 1 |'), undefined);
  assert.deepEqual(tableIn('| a | b |\n|---|---|\n| 1 | 2 |')?.cells, [['a', 'b'], ['1', '2']]);
});

// Second review of Depot PR #1607.
const edit = (before: string, root = false) => startEdit('b00000001', before, root);
test('editing the root keeps {{mindmap}} where it was', () => {
  const save = (text: string, draft: string) => { const e = edit(text, true); return finishEdit({ ...e, draft }, text); };
  assert.equal(edit('Plan {{mindmap}}', true).draft, 'Plan');
  assert.deepEqual(save('Plan {{mindmap}}', 'Plan B'), { write: 'Plan B {{mindmap}}' });
  assert.deepEqual(save('{{[[mindmap]]}} Plan', 'Plan B'), { write: '{{[[mindmap]]}} Plan B' });
  assert.deepEqual(save('{{mindmap}}', 'Plan'), { write: 'Plan {{mindmap}}' });
  assert.deepEqual(save('Plan\n{{mindmap: wide}}', 'Plan B'), { write: 'Plan B\n{{mindmap: wide}}' });
  // Text on both sides: there is no telling what goes where, so the whole block is edited as it is.
  assert.equal(edit('Plan {{mindmap}} for May', true).draft, 'Plan {{mindmap}} for May');
  assert.deepEqual(save('Plan {{mindmap}} for May', 'Plan {{mindmap}} for June'), { write: 'Plan {{mindmap}} for June' });
  assert.deepEqual(save('Plan {{mindmap}}', 'Plan'), {});
  // Elsewhere the macro is ordinary text of the node.
  assert.equal(edit('Plan {{mindmap}}').draft, 'Plan {{mindmap}}');
});

test('an edit never overwrites text that changed while it was open', () => {
  assert.deepEqual(finishEdit(edit('Beta'), 'Beta, edited elsewhere'), {}); // untouched: nothing to save
  assert.deepEqual(finishEdit({ ...edit('Beta'), draft: 'Beta two' }, 'Beta'), { write: 'Beta two' });
  assert.deepEqual(finishEdit({ ...edit('Beta'), draft: 'Beta two' }, 'Beta, edited elsewhere'), { conflict: 'Beta two' });
  assert.deepEqual(finishEdit({ ...edit('Beta'), draft: 'Beta two' }, 'Beta two'), {}); // the same text by now
  assert.deepEqual(finishEdit({ ...edit('Beta'), draft: 'Beta two' }, undefined), { conflict: 'Beta two' });
  assert.deepEqual(finishEdit({ ...edit('Plan {{mindmap}}', true), draft: 'Plan B' }, 'Plan C {{mindmap}}'), { conflict: 'Plan B {{mindmap}}' });
  assert.deepEqual(finishEdit({ ...edit('Beta'), draft: '  ' }, 'Beta'), {});
});

test('undoing the deletion of several branches puts them back in order', async () => {
  for (const picked of [['B', 'C'], ['C', 'B'], ['A', 'C', 'D'], ['D', 'A', 'B'], ['A', 'B', 'C', 'D', 'E']]) {
    const g = fakeGraph({ P: ['A', 'B', 'C', 'D', 'E'] }), parent = g.page('P')!.uid, before = g.dump();
    let log: ChangeRecord[] = [];
    const writes = createWrites({ api: g.api, read: () => log, save: async next => { log = next; } });
    const places = picked.map(text => ({ uid: g.find(text), parent, order: 'ABCDE'.indexOf(text) }));
    const record = await writes.apply('delete', deletionOrder(places).map(p => ({ kind: 'delete' as const, parent: p.parent, order: p.order, snapshot: writes.snapshot(p.uid)! })));
    assert.equal(record.changes.length, picked.length);
    assert.deepEqual(await writes.undo(record.id), { undone: picked.length, conflicts: 0 });
    assert.equal(g.dump(), before, picked.join());
  }
});
