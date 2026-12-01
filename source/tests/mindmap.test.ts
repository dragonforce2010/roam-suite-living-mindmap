import assert from 'node:assert/strict';
import test from 'node:test';
import { fromPull, layout, neighbour, plain, printable, rootLabel, toMarkdown, toOpml, visible, within } from '../packages/mindmap/src/model.ts';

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
