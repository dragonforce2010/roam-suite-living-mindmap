import assert from 'node:assert/strict';
import test from 'node:test';
import { findMarkdownTables, normalizeTable, parseClipboardTable, parseDelimited, parseMarkdownTable, pasteCells, readNativeTable, replaceMarkdownTable, serializeMarkdownTable, serializeTSV, splitMarkdownRow } from '../packages/knowledge/src/table.ts';

test('Markdown table keeps leading/trailing text and whitespace intact', () => {
  const original = '\nIntro [[ref]]\n\n| H | Empty |\n| :--- | ---: |\n| a |  |\n\nAfter\n';
  const parsed = parseMarkdownTable(original)!;
  assert.equal(parsed.before, '\nIntro [[ref]]\n\n');
  assert.equal(parsed.after, '\n\nAfter\n');
  assert.deepEqual(parsed.align, ['left', 'right']);
  parsed.cells[1][0] = 'changed';
  assert.equal(replaceMarkdownTable(parsed, parsed), original.replace('| a |', '| changed |'));
});
test('table roundtrip preserves links, escaped pipes, backslashes, HTML-looking content and newlines', () => {
  const cells = [['header', 'second'], ['[[page]] and `a|b`', 'one\ntwo'], ['literal <br> &amp;', 'pipe|slash\\']];
  const text = serializeMarkdownTable(normalizeTable(cells));
  assert.deepEqual(parseMarkdownTable(text)?.cells, cells);
  assert.deepEqual(splitMarkdownRow('| `a|b` | x\\|y | |'), ['`a|b`', 'x\\|y', '']);
});
test('ambiguous Markdown refuses ragged rows and ignores fenced tables', () => {
  assert.throws(() => parseMarkdownTable('| a | b |\n| --- | --- |\n| only one |'), /Ragged/);
  assert.equal(parseMarkdownTable('```\n| a | b |\n| --- | --- |\n```'), undefined);
  assert.equal(parseMarkdownTable('ordinary text'), undefined);
});
test('selecting a later Markdown table leaves earlier tables and surrounding text intact', () => {
  const text = '| a |\n| --- |\n| first |\n\nBetween\n\n| b |\n| --- |\n| second |\nAfter';
  const tables = findMarkdownTables(text); assert.equal(tables.length, 2);
  tables[1].cells[1][0] = 'updated';
  assert.equal(replaceMarkdownTable(tables[1], tables[1]), text.replace('second', 'updated'));
});
test('spreadsheet paste supports multiline, empty cells, escaped quotes and CSV', () => {
  const text = '"a\nb"\t"quote""x"\t\nlast\t\tvalue\n';
  assert.deepEqual(parseDelimited(text), [['a\nb', 'quote"x', ''], ['last', '', 'value']]);
  const cells = [['a\nb', 'x\ty', 'q"uote'], ['', '', '']];
  assert.deepEqual(parseDelimited(serializeTSV(cells)), cells);
  assert.deepEqual(parseDelimited('"a,b",,c', ','), [['a,b', '', 'c']]);
  assert.throws(() => parseDelimited('"unclosed'), /Unclosed/);
});
test('paste expands rectangular data without losing existing cells', () => {
  const result = pasteCells(normalizeTable([['a', 'b'], ['c', 'd']]), [['X', 'Y'], ['Z', '']], 1, 1);
  assert.deepEqual(result.cells, [['a', 'b', ''], ['c', 'X', 'Y'], ['', 'Z', '']]);
});
test('ordinary multiline clipboard remains text within one cell', () => {
  assert.equal(parseClipboardTable('first line\nsecond line'), undefined);
  assert.equal(parseClipboardTable('text,with,commas'), undefined);
  assert.deepEqual(parseClipboardTable('first\tsecond\nthird\tfourth'), [['first', 'second'], ['third', 'fourth']]);
});
test('native table paths preserve cell identities and reject branching or cycles', () => {
  const root = { uid: 'table0001', text: '{{[[table]]}}' };
  const blocks = [{ uid: 'cell00001', text: 'one', parentUid: root.uid, order: 0 }, { uid: 'cell00002', text: 'two', parentUid: 'cell00001', order: 0 }, { uid: 'cell00003', text: 'three', parentUid: root.uid, order: 1 }];
  assert.deepEqual(readNativeTable(root, blocks).rows.map(row => row.map(cell => cell.uid)), [['cell00001', 'cell00002'], ['cell00003']]);
  assert.throws(() => readNativeTable(root, [...blocks, { uid: 'cell00004', text: 'branch', parentUid: 'cell00001', order: 1 }]), /branching/);
  assert.throws(() => readNativeTable({ ...root, text: 'not table' }, blocks), /native/);
});
