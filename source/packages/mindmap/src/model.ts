// Living Mindmap: tree from Roam pulls, layout, keyboard navigation, moves and exports. Pure.
import { parseMarkdownTable } from '../../knowledge/src/table.ts';
import type { MarkdownTable } from '../../knowledge/src/table.ts';

export interface MapNode { uid: string; text: string; children: MapNode[] }
export interface Size { w: number; h: number }
export interface Placed { uid: string; x: number; y: number; w: number; h: number; depth: number; side: 1 | -1; parent: string | null; stacked?: boolean }
export interface Layout { nodes: Map<string, Placed>; width: number; height: number; links: { from: string; to: string }[]; vertical?: boolean }
export type Direction = 'right' | 'balanced' | 'down';

/** Roam pull (`:block/children ...`, `:block/order`) → ordered tree. */
export function fromPull(pull: any, rootText?: string): MapNode {
  const walk = (b: any): MapNode => ({
    uid: b[':block/uid'], text: b[':block/string'] ?? b[':node/title'] ?? '',
    children: [...(b[':block/children'] ?? [])].sort((x: any, y: any) => (x[':block/order'] ?? 0) - (y[':block/order'] ?? 0)).map(walk),
  });
  const root = walk(pull ?? {});
  if (rootText !== undefined) root.text = rootText;
  return root;
}

const MACRO = /\{\{\s*(?:\[\[mindmap\]\]|mindmap)\s*(?::[^}]*)?\}\}/g;
/** Removes `{{mindmap}}` from the host block's text for the root label. */
export const rootLabel = (text: string) => text.replace(MACRO, '').trim();

/** An open editor: the block as it was when editing began, and how the draft becomes its new text. */
export interface Edit { uid: string; before: string; start: string; draft: string; wrap: [string, string] }
/**
 * On the root the macro is not shown, so it is put back around the draft. With text on both sides
 * of it the whole block is edited as it is, like any other node.
 */
export function startEdit(uid: string, before: string, root = false): Edit {
  const whole: Edit = { uid, before, start: before, draft: before, wrap: ['', ''] };
  const [macro, ...more] = root ? before.matchAll(MACRO) : [];
  if (!macro || more.length) return whole;
  const head = before.slice(0, macro.index), tail = before.slice(macro.index! + macro[0].length);
  if (!tail.trim()) { const start = head.trimEnd(); return { ...whole, start, draft: start, wrap: ['', start ? before.slice(start.length) : ` ${macro[0]}`] }; }
  if (!head.trim()) { const start = tail.trimStart(); return { ...whole, start, draft: start, wrap: [before.slice(0, before.length - start.length), ''] }; }
  return whole;
}
/** What to do when the editor closes; `live` is the block's text now, undefined when it is gone. */
export function finishEdit(e: Edit, live: string | undefined): { write?: string; conflict?: string } {
  if (e.draft === e.start || !e.draft.trim()) return {};
  const text = e.wrap[0] + e.draft + e.wrap[1];
  if (live === text) return {};
  return live === e.before ? { write: text } : { conflict: text };
}

/** Positions for deleting several blocks one after another, so that undoing them in reverse restores the order. */
export const deletionOrder = <T extends { parent: string; order: number }>(places: readonly T[]): T[] =>
  places.map((p, i) => ({ ...p, order: p.order - places.slice(0, i).filter(q => q.parent === p.parent && q.order < p.order).length }));

/** Nodes hidden by map-local collapse are omitted from layout but keep their data. */
export function visible(node: MapNode, collapsed: ReadonlySet<string>): MapNode {
  return { ...node, children: collapsed.has(node.uid) ? [] : node.children.map(c => visible(c, collapsed)) };
}

export const GAP_X = 48, GAP_Y = 12;

/**
 * Horizontal tree: each depth gets a column as wide as its widest node; siblings stack by
 * subtree height. `balanced` splits the root's children to both sides by height.
 */
export function layout(root: MapNode, size: (uid: string) => Size, direction: Direction = 'right'): Layout {
  if (direction === 'down') return layoutDown(root, size);
  const nodes = new Map<string, Placed>();
  const links: { from: string; to: string }[] = [];
  const colWidth = new Map<string, number>();
  const key = (side: number, depth: number) => `${side}:${depth}`;
  const measure = (n: MapNode, side: 1 | -1, depth: number) => {
    const k = key(side, depth); colWidth.set(k, Math.max(colWidth.get(k) ?? 0, size(n.uid).w));
    n.children.forEach(c => measure(c, side, depth + 1));
  };
  const heightMemo = new Map<string, number>();
  const height = (n: MapNode): number => {
    if (heightMemo.has(n.uid)) return heightMemo.get(n.uid)!;
    const own = size(n.uid).h;
    const kids = n.children.reduce((s, c, i) => s + height(c) + (i ? GAP_Y : 0), 0);
    const h = Math.max(own, kids); heightMemo.set(n.uid, h); return h;
  };
  let left: MapNode[] = [], right: MapNode[] = root.children;
  if (direction === 'balanced' && root.children.length > 1) {
    const total = root.children.reduce((s, c) => s + height(c), 0);
    let acc = 0; right = []; left = [];
    for (const c of root.children) { (acc < total / 2 ? right : left).push(c); acc += height(c); }
  }
  right.forEach(c => measure(c, 1, 1)); left.forEach(c => measure(c, -1, 1));
  const rootSize = size(root.uid);
  const xFor = (side: 1 | -1, depth: number): number => {
    let x = side === 1 ? rootSize.w + GAP_X : -GAP_X;
    for (let d = 1; d < depth; d++) x += side * ((colWidth.get(key(side, d)) ?? 0) + GAP_X);
    return side === 1 ? x : x - (colWidth.get(key(side, depth)) ?? 0);
  };
  const place = (n: MapNode, side: 1 | -1, depth: number, top: number, parent: string) => {
    const s = size(n.uid), h = height(n);
    const x = side === 1 ? xFor(side, depth) : xFor(side, depth) + (colWidth.get(key(side, depth)) ?? 0) - s.w;
    nodes.set(n.uid, { uid: n.uid, x, y: top + (h - s.h) / 2, w: s.w, h: s.h, depth, side, parent });
    links.push({ from: parent, to: n.uid });
    let y = top + (h - n.children.reduce((sum, c, i) => sum + height(c) + (i ? GAP_Y : 0), 0)) / 2;
    for (const c of n.children) { place(c, side, depth + 1, y, n.uid); y += height(c) + GAP_Y; }
  };
  const stack = (list: MapNode[], side: 1 | -1) => {
    const total = list.reduce((s, c, i) => s + height(c) + (i ? GAP_Y : 0), 0);
    let y = -total / 2; for (const c of list) { place(c, side, 1, y, root.uid); y += height(c) + GAP_Y; }
  };
  stack(right, 1); stack(left, -1);
  nodes.set(root.uid, { uid: root.uid, x: 0, y: -rootSize.h / 2, w: rootSize.w, h: rootSize.h, depth: 0, side: 1, parent: null });
  // Shift everything into positive space.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of nodes.values()) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h); }
  for (const p of nodes.values()) { p.x -= minX; p.y -= minY; }
  return { nodes, links, width: maxX - minX, height: maxY - minY };
}

export function index(root: MapNode) {
  const parent = new Map<string, string | null>([[root.uid, null]]);
  const byUid = new Map<string, MapNode>([[root.uid, root]]);
  const walk = (n: MapNode) => n.children.forEach(c => { parent.set(c.uid, n.uid); byUid.set(c.uid, c); walk(c); });
  walk(root);
  return { parent, byUid };
}

/** Arrow-key target in the visible map: left/right follow the side; up/down move among siblings. */
export function neighbour(root: MapNode, placed: Layout, uid: string, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'): string {
  const { parent, byUid } = index(root);
  const p = placed.nodes.get(uid); if (!p) return root.uid;
  const outward = (p.side === 1) === (key === 'ArrowRight');
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (uid === root.uid) {
      const side = key === 'ArrowRight' ? 1 : -1;
      return root.children.find(c => placed.nodes.get(c.uid)?.side === side)?.uid ?? uid;
    }
    if (outward) return byUid.get(uid)!.children.find(c => placed.nodes.has(c.uid))?.uid ?? uid;
    return parent.get(uid) ?? uid;
  }
  const par = parent.get(uid); if (!par) return uid;
  const sibs = byUid.get(par)!.children.filter(c => placed.nodes.get(c.uid)?.side === p.side);
  const i = sibs.findIndex(c => c.uid === uid);
  return sibs[Math.max(0, Math.min(sibs.length - 1, i + (key === 'ArrowDown' ? 1 : -1)))]?.uid ?? uid;
}

/** True when `target` is `uid` or inside its subtree (a node cannot move into itself). */
export function within(root: MapNode, uid: string, target: string): boolean {
  const { parent } = index(root);
  for (let t: string | null | undefined = target; t; t = parent.get(t)) if (t === uid) return true;
  return false;
}

export function toMarkdown(root: MapNode): string {
  const lines = [`# ${root.text}`];
  const walk = (n: MapNode, depth: number) => n.children.forEach(c => { lines.push(`${'  '.repeat(depth)}- ${c.text.replace(/\n/g, ' ')}`); walk(c, depth + 1); });
  walk(root, 0);
  return lines.join('\n') + '\n';
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function toOpml(root: MapNode): string {
  const walk = (n: MapNode, pad: string): string => n.children.map(c => c.children.length
    ? `${pad}<outline text="${xml(plain(c.text))}">\n${walk(c, pad + '  ')}${pad}</outline>\n`
    : `${pad}<outline text="${xml(plain(c.text))}"/>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>${xml(plain(root.text))}</title></head>\n  <body>\n${walk(root, '    ')}  </body>\n</opml>\n`;
}

/** Readable text for exports: Roam markup without brackets, macros or attributes noise. */
export function plain(text: string): string {
  return text.split('\n')[0]
    .replace(/\{\{\[\[(TODO|DONE)\]\]\}\}\s*/g, (_, s) => s === 'DONE' ? '☑ ' : '☐ ')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/\[([^\]]+)\]\(\[\[[^\]]+\]\]\)/g, '$1')
    .replace(/#\[\[([^\]]+)\]\]/g, '#$1').replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\(\(([\w-]{9})\)\)/g, '↗').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\^\^([^^]+)\^\^/g, '$1')
    .replace(/\$\$([^$]+)\$\$/g, '$1').trim();
}

/** Task macros as glyphs for print (checkbox inputs print blank). */
export const printable = (s: string) => s.replace(/\{\{\s*(?:\[\[)?(TODO|DONE)(?:\]\])?\s*\}\}\s*/g, (_, m) => (m === 'DONE' ? '☑ ' : '☐ '));

export const GAP_DOWN_X = 20, GAP_DOWN_Y = 40;

/**
 * Top-down tree (org chart): rows by depth, each parent centred over its children. A parent whose
 * children are all leaves lists them in a column beneath it, so wide outlines stay readable
 * (seen in Roam: a 25-leaf page fitted to an unreadable strip).
 */
function layoutDown(root: MapNode, size: (uid: string) => Size): Layout {
  const nodes = new Map<string, Placed>();
  const links: { from: string; to: string }[] = [];
  const stacked = (n: MapNode) => n.children.length > 0 && n.children.every(c => !c.children.length) && n !== root;
  const box = new Map<string, { w: number; h: number }>();
  const measure = (n: MapNode): { w: number; h: number } => {
    const s = size(n.uid);
    let w = s.w, h = s.h;
    if (stacked(n)) { const kids = n.children.map(c => size(c.uid)); w = Math.max(s.w, 18 + Math.max(...kids.map(k => k.w))); h = s.h + kids.reduce((t, k) => t + k.h + 10, 0) + 8; }
    else if (n.children.length) { const kids = n.children.map(measure); w = Math.max(s.w, kids.reduce((t, k, i) => t + k.w + (i ? GAP_DOWN_X : 0), 0)); h = s.h + GAP_DOWN_Y + Math.max(...kids.map(k => k.h)); }
    const b = { w, h }; box.set(n.uid, b); return b;
  };
  measure(root);
  const place = (n: MapNode, left: number, top: number, depth: number, parent: string | null): Placed => {
    const s = size(n.uid), b = box.get(n.uid)!;
    if (stacked(n)) {
      const p: Placed = { uid: n.uid, x: left + (b.w - s.w) / 2, y: top, w: s.w, h: s.h, depth, side: 1, parent };
      nodes.set(n.uid, p); if (parent) links.push({ from: parent, to: n.uid });
      let y = top + s.h + 10; const x = p.x + 18;
      for (const c of n.children) { const cs = size(c.uid); nodes.set(c.uid, { uid: c.uid, x, y, w: cs.w, h: cs.h, depth: depth + 1, side: 1, parent: n.uid, stacked: true }); links.push({ from: n.uid, to: c.uid }); y += cs.h + 10; }
      return p;
    }
    const kidsW = n.children.reduce((t, c, i) => t + box.get(c.uid)!.w + (i ? GAP_DOWN_X : 0), 0);
    let x = left + (b.w - kidsW) / 2;
    const placed: Placed[] = [];
    for (const c of n.children) { placed.push(place(c, x, top + s.h + GAP_DOWN_Y, depth + 1, n.uid)); x += box.get(c.uid)!.w + GAP_DOWN_X; }
    const centre = placed.length ? (placed[0].x + placed[placed.length - 1].x + placed[placed.length - 1].w) / 2 : left + b.w / 2;
    const p: Placed = { uid: n.uid, x: centre - s.w / 2, y: top, w: s.w, h: s.h, depth, side: 1, parent };
    nodes.set(n.uid, p); if (parent) links.push({ from: parent, to: n.uid });
    return p;
  };
  place(root, 0, 0, 0, null);
  let minX = Infinity, maxX = -Infinity, maxY = 0;
  for (const p of nodes.values()) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h); }
  for (const p of nodes.values()) p.x -= minX;
  return { nodes, links, width: maxX - minX, height: maxY, vertical: true };
}

/** Branch colour index: each first-level child and its subtree share one; the root is -1. */
export function branchOf(root: MapNode): Map<string, number> {
  const out = new Map<string, number>([[root.uid, -1]]);
  const walk = (n: MapNode, b: number) => { out.set(n.uid, b); n.children.forEach(c => walk(c, b)); };
  root.children.forEach((c, i) => walk(c, i));
  return out;
}

/** Nodes whose readable text contains `query` (case-insensitive), in outline order; never the root. */
export function search(root: MapNode, query: string): string[] {
  const q = query.trim().toLowerCase(); if (!q) return [];
  const out: string[] = [];
  const walk = (n: MapNode) => n.children.forEach(c => { if (plain(c.text).toLowerCase().includes(q) || c.text.toLowerCase().includes(q)) out.push(c.uid); walk(c); });
  walk(root);
  return out;
}

/** Roam move target for Alt+↑/↓ among siblings (Roam counts the order before removal). */
export function reorderTarget(root: MapNode, uid: string, dir: -1 | 1): { parent: string; order: number } | null {
  const { parent, byUid } = index(root);
  const par = parent.get(uid); if (!par) return null;
  const sibs = byUid.get(par)!.children; const i = sibs.findIndex(c => c.uid === uid);
  const j = i + dir; if (j < 0 || j >= sibs.length) return null;
  return { parent: par, order: dir === 1 ? i + 2 : j };
}

/** Collapsed nodes come from Roam's own open state, so the map and the outline agree. */
export function collapsedFromPull(pull: any): Set<string> {
  const out = new Set<string>();
  const walk = (b: any) => (b[':block/children'] ?? []).forEach((c: any) => { if (c[':block/open'] === false && (c[':block/children'] ?? []).length) out.add(c[':block/uid']); walk(c); });
  walk(pull ?? {});
  return out;
}

/** Linked references as a map: the page, the pages that mention it, then the referencing blocks. */
export function refsTree(title: string, rows: readonly { page: string; pageUid: string; block: any }[]): MapNode {
  const pages = new Map<string, MapNode>();
  for (const r of rows) {
    const key = `page:${r.pageUid}`;
    if (!pages.has(key)) pages.set(key, { uid: key, text: r.page, children: [] });
    pages.get(key)!.children.push(fromPull(r.block));
  }
  return { uid: `refs:${title}`, text: title, children: [...pages.values()] };
}

/** One branch on its own, with the path from the root for a breadcrumb. */
export function focusTree(root: MapNode, uid: string): { root: MapNode; path: MapNode[] } | null {
  const { parent, byUid } = index(root);
  const node = byUid.get(uid); if (!node) return null;
  const path: MapNode[] = [];
  for (let u: string | null | undefined = uid; u; u = parent.get(u)) path.unshift(byUid.get(u)!);
  return { root: node, path };
}

/** Print text: task glyphs, and inline `name:: value` attributes as bold labels (outside code and URLs). */
export function printText(s: string): string {
  return printable(s).split(/(`[^`\n]*`)/g).map((part, i) => (i % 2 ? part : part.replace(/(^|\s)([^\s:`[\]]+)::(?=\s|$)/g, '$1**$2:**'))).join('');
}

export interface DocNode { string: string; heading?: number; children: DocNode[] }
const mdInline = (s: string) => s
  .replace(/\{\{\s*(?:\[\[)?DONE(?:\]\])?\s*\}\}\s*/g, '[x] ').replace(/\{\{\s*(?:\[\[)?TODO(?:\]\])?\s*\}\}\s*/g, '[ ] ')
  .replace(/\[([^\]\n]+)\]\(\[\[[^\]]+\]\]\)/g, '$1').replace(/#\[\[([^\]]+)\]\]/g, '#$1').replace(/\[\[([^\]]+)\]\]/g, '$1')
  .replace(/\^\^([^^]+)\^\^/g, '==$1==').replace(/\s*\{\{(?!\s*\[\[(?:TODO|DONE))[^}]*\}\}/g, '').trimEnd();

/** A page as a portable Markdown document: heading blocks become headings, the rest a nested list. */
export function toMarkdownDoc(title: string, nodes: readonly DocNode[]): string {
  const out: string[] = [`# ${title}`, ''];
  const item = (n: DocNode, depth: number) => {
    const pad = '  '.repeat(depth), text = mdInline(n.string);
    const lines = text.split('\n');
    if (lines.length > 1 && /^\s*\|/.test(lines[0])) out.push(`${pad}-`, ...lines.map(l => `${pad}  ${l}`));
    else out.push(`${pad}- ${lines[0]}`, ...lines.slice(1).map(l => `${pad}  ${l}`));
    n.children.forEach(c => item(c, depth + 1));
  };
  for (const n of nodes) {
    if (n.heading) { if (out[out.length - 1] !== '') out.push(''); out.push(`${'#'.repeat(Math.min(6, n.heading + 1))} ${mdInline(n.string)}`, ''); n.children.forEach(c => item(c, 0)); }
    else item(n, 0);
  }
  return out.join('\n').replace(/\n+$/, '') + '\n';
}

const PAPER_MM = { A4: 297, Letter: 279.4 } as const;
/** Rough page count for the preview: content height against the printable height (96 dpi). */
export const pagesFor = (heightPx: number, paper: keyof typeof PAPER_MM, marginMm: number) => Math.max(1, Math.ceil(heightPx / (((PAPER_MM[paper] - 2 * marginMm) * 96) / 25.4)));

/** The nodes whose ancestors are not in the list too: a branch moves and is deleted as a whole. */
export function topmost(tree: MapNode, uids: readonly string[]): string[] {
  const listed = new Set(uids), inner = new Set<string>();
  const walk = (n: MapNode, below: boolean) => { if (below) inner.add(n.uid); n.children.forEach(c => walk(c, below || listed.has(n.uid))); };
  walk(tree, false);
  return uids.filter(u => !inner.has(u));
}

/** The Markdown table in a block; a table with uneven rows is shown as the text it is. */
export function tableIn(text: string): MarkdownTable | undefined {
  try { return parseMarkdownTable(text); } catch { return undefined; }
}
