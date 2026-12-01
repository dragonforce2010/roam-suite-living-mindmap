// Living Mindmap: tree from Roam pulls, layout, keyboard navigation, moves and exports. Pure.

export interface MapNode { uid: string; text: string; children: MapNode[] }
export interface Size { w: number; h: number }
export interface Placed { uid: string; x: number; y: number; w: number; h: number; depth: number; side: 1 | -1; parent: string | null }
export interface Layout { nodes: Map<string, Placed>; width: number; height: number; links: { from: string; to: string }[] }
export type Direction = 'right' | 'balanced';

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

/** Removes `{{mindmap}}` from the host block's text for the root label. */
export const rootLabel = (text: string) => text.replace(/\{\{\s*(?:\[\[mindmap\]\]|mindmap)\s*(?::[^}]*)?\}\}/g, '').trim();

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
