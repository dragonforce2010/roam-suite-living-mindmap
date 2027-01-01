// The living mind map: a view of real blocks that can be edited in place.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Classes, Icon, Menu, MenuDivider, MenuItem, Popover, Position, Tooltip } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { Keys } from '../../core/src/v2/ui.tsx';
import { liveString } from '../../core/src/v2/writes.ts';
import { branchOf, collapsedFromPull, deletionOrder, finishEdit, focusTree, fromPull, index, layout, neighbour, plain, refsTree, reorderTarget, rootLabel, search, startEdit, tableIn, toMarkdown, toOpml, topmost, visible, within } from './model.ts';
import type { Direction, Edit, Layout, MapNode, Size } from './model.ts';
import { downloadPng, downloadText, toSvg } from './export.ts';

const PULL = '[:block/uid :block/string :node/title :block/order :block/open {:block/children ...}]';
/** Roam's own editors inside a node: an embedded block, a code block. Their keys are not the map's. */
const EDITABLE = 'input, textarea, select, [contenteditable="true"], .cm-editor, .CodeMirror';
const REFS = '[{:block/_refs [:block/uid {:block/page [:block/uid :node/title]}]}]';
const BPMenuItem = MenuItem as unknown as React.ComponentType<any>;
const BPPopover = Popover as unknown as React.ComponentType<any>;
const BPTooltip = Tooltip as unknown as React.ComponentType<any>;
const BPMenu = Menu as unknown as React.ComponentType<any>;
const BPButton = Button as unknown as React.ComponentType<any>;

/** Branch hues tuned to read on white and on Roam's dark themes. */
export const BRANCH = ['#4c7bf4', '#e0763a', '#16a37f', '#b46be0', '#d4a417', '#e0567a', '#2b9fc2', '#7c8a2e'];

function NodeLabel({ ctx, text, onSize }: { ctx: Ctx; text: string; onSize(s: Size): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!; el.innerHTML = '';
    const rendered: HTMLElement[] = [];
    const render = (target: HTMLElement, string: string) => { ctx.api.ui.components.renderString({ el: target, string }); rendered.push(target); };
    const table = tableIn(text);
    if (table) {
      // (seen in Roam) a Markdown table showed as raw pipes inside its node.
      if (table.before.trim()) { const d = document.createElement('div'); render(d, table.before.trim()); el.append(d); }
      const t = document.createElement('table'); t.className = 'rmm-table';
      table.cells.forEach((row, r) => { const tr = document.createElement('tr'); row.forEach(cell => { const td = document.createElement(r ? 'td' : 'th'); render(td, cell); tr.append(td); }); t.append(tr); });
      el.append(t);
    } else if (text.trim()) {
      // (seen in Roam) two changes in a row left the node blank: each rendering gets an element of its own.
      const d = document.createElement('div'); el.append(d); render(d, text);
    }
    else el.textContent = ' ';
    return () => { for (const target of rendered) { try { ctx.api.ui.components.unmountNode({ el: target }); } catch { /* not mounted */ } } };
  }, [text]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const report = () => onSize({ w: Math.ceil(el.offsetWidth) + 24, h: Math.ceil(el.offsetHeight) + 14 });
    report();
    const ro = new ResizeObserver(report); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="rmm-label" />;
}

export interface MindMapProps { ctx: Ctx; rootUid: string; full?: boolean; onOpenFull?(): void; source?: 'block' | 'refs' }

export function MindMap({ ctx, rootUid, full, onOpenFull, source = 'block' }: MindMapProps) {
  const t = ctx.t;
  const api = ctx.api;
  const virtual = (uid: string) => uid.includes(':');
  const [tree, setTree] = useState<MapNode | null>(null);
  const [rootOpen, setRootOpen] = useState(true);
  const [rootIsPage, setRootIsPage] = useState(false);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const prefKey = `map-${rootUid}`;
  const prefs = ctx.settings.get<{ direction: Direction; colors?: boolean }>(prefKey, { direction: 'right', colors: true });
  const [direction, setDirection] = useState<Direction>(prefs.direction ?? 'right');
  const [colors, setColors] = useState(prefs.colors !== false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string[]>([]);
  const [clip, setClip] = useState<string[]>([]);
  const [editing, showEditing] = useState<(Edit & { fresh: boolean }) | null>(null);
  // The state of a handler is the one it was rendered with; the ref says at once that an edit has ended.
  const edit = useRef(editing);
  const setEditing = (next: typeof editing) => { edit.current = next; showEditing(next); };
  const [view, setView] = useState({ x: 16, y: 16, k: 1 });
  const [drag, setDrag] = useState<{ uids: string[]; x: number; y: number; over: string | null } | null>(null);
  const [find, setFind] = useState<{ q: string; i: number } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [outline, setOutline] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const primary = selected[selected.length - 1] ?? null;

  const reload = useCallback(() => {
    const p = api.pull(PULL, [':block/uid', rootUid]);
    if (!p) { setTree(null); return; }
    const root = fromPull(p);
    root.text = p[':node/title'] ?? rootLabel(root.text);
    setTree(root); setCollapsed(collapsedFromPull(p)); setRootOpen(p[':block/open'] !== false); setRootIsPage(p[':node/title'] !== undefined);
  }, [rootUid]);
  useEffect(() => {
    if (source === 'refs') return watchRefs();
    reload();
    let timer = 0;
    const cb = () => { clearTimeout(timer); timer = window.setTimeout(reload, 120); };
    const eid = `[:block/uid "${rootUid}"]`;
    api.data.addPullWatch(PULL, eid, cb);
    return () => { clearTimeout(timer); api.data.removePullWatch(PULL, eid, cb); };
  }, [rootUid, source]);
  /**
   * (seen in Roam) a pull watch on reverse references crashed the whole app. So each referencing block
   * is watched on its own and read again only when it changes; the timer just looks which blocks there are.
   */
  const watchRefs = () => {
    const blocks = new Map<string, { page: string; pageUid: string; block: any; off(): void }>();
    let seen = '', timer = 0;
    const show = () => setTree(refsTree(api.pull('[:node/title]', [':block/uid', rootUid])?.[':node/title'] ?? '', [...blocks.values()].filter(b => b.block)));
    const later = () => { clearTimeout(timer); timer = window.setTimeout(show, 120); };
    const look = () => {
      const refs: any[] = (api.pull(REFS, [':block/uid', rootUid])?.[':block/_refs'] ?? []).filter((b: any) => b[':block/page']);
      const key = JSON.stringify(refs.map(b => [b[':block/uid'], b[':block/page'][':node/title']]).sort());
      if (key === seen) return; seen = key;
      const now = new Set(refs.map(b => b[':block/uid']));
      for (const [uid, b] of blocks) if (!now.has(uid)) { b.off(); blocks.delete(uid); }
      for (const ref of refs) {
        const uid: string = ref[':block/uid'], where = { page: ref[':block/page'][':node/title'] ?? '', pageUid: ref[':block/page'][':block/uid'] };
        const known = blocks.get(uid); if (known) { Object.assign(known, where); continue; }
        const eid = `[:block/uid "${uid}"]`, read = () => api.pull(PULL, [':block/uid', uid]);
        const changed = () => { const b = blocks.get(uid); if (b) { b.block = read(); later(); } };
        api.data.addPullWatch(PULL, eid, changed);
        blocks.set(uid, { ...where, block: read(), off: () => api.data.removePullWatch(PULL, eid, changed) });
      }
      show();
    };
    look();
    const poll = window.setInterval(() => { if (!document.hidden) look(); }, 2500);
    return () => { clearInterval(poll); clearTimeout(timer); for (const b of blocks.values()) b.off(); };
  };
  const savePrefs = (next: { direction?: Direction; colors?: boolean }) => void ctx.settings.set(prefKey, { direction, colors, ...next });

  const focused = useMemo(() => (tree && focus ? focusTree(tree, focus) : null), [tree, focus]);
  const shownRoot = focused?.root ?? tree;
  const shown = useMemo(() => shownRoot && visible(shownRoot, collapsed), [shownRoot, collapsed]);
  const sizeOf = (uid: string): Size => sizes[uid] ?? { w: 80, h: 30 };
  const placed: Layout | null = useMemo(() => shown && layout(shown, sizeOf, direction), [shown, sizes, direction]);
  const measured = shown ? [...index(shown).byUid.keys()].every(u => sizes[u]) : false;
  // Hide only until the first full measurement; later additions must not blank the map (seen in Roam).
  const shownOnce = useRef(false); if (measured) shownOnce.current = true;
  // Sizes arrive one label at a time; flush them once per frame (seen in Roam: a 1,100-node map
  // re-rendered once per label and stayed blank for over 30 s).
  const pendingSizes = useRef<Record<string, Size>>({}); const flushQueued = useRef(0);
  const onSize = useCallback((uid: string, s: Size) => {
    pendingSizes.current[uid] = s;
    if (flushQueued.current) return;
    flushQueued.current = requestAnimationFrame(() => {
      flushQueued.current = 0; const batch = pendingSizes.current; pendingSizes.current = {};
      setSizes(prev => { let changed = false; const next = { ...prev }; for (const [u, v] of Object.entries(batch)) if (prev[u]?.w !== v.w || prev[u]?.h !== v.h) { next[u] = v; changed = true; } return changed ? next : prev; });
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(flushQueued.current), []);
  const branches = useMemo(() => (tree ? branchOf(tree) : new Map<string, number>()), [tree]);
  const matches = useMemo(() => (tree && find?.q ? search(shownRoot ?? tree, find.q) : []), [tree, shownRoot, find?.q]);
  const current = find && matches.length ? matches[find.i % matches.length] : null;

  // Keep fitting while Roam finishes rendering labels; stop once the user zooms or pans.
  const [autoFit, setAutoFit] = useState(true);
  const [boxH, setBoxH] = useState(260);
  const fit = useCallback(() => {
    if (!placed || !box.current || !shown) return;
    const W = box.current.clientWidth;
    let k = Math.min(1.1, Math.max(full ? 0.2 : 0.7, (W - 40) / placed.width));
    let H = box.current.clientHeight;
    if (!full) { H = Math.min(600, Math.max(220, placed.height * k + 64)); k = Math.max(0.7, Math.min(k, (H - 64) / placed.height)); setBoxH(H); }
    else k = Math.min(k, (H - 48) / placed.height);
    const root = placed.nodes.get(shown.uid)!;
    const x = placed.width * k <= W - 40 ? (W - placed.width * k) / 2 : Math.min(20, Math.max(W - 20 - placed.width * k, W / 2 - (root.x + root.w / 2) * k));
    setView({ k, x, y: (H - placed.height * k) / 2 + (full ? 0 : 10) });
  }, [placed, full, shown]);
  useEffect(() => { if (measured && autoFit) fit(); }, [measured, autoFit, fit]);
  const manual = () => setAutoFit(false);
  // Search: bring the current match into view.
  useEffect(() => {
    if (!current || !placed || !box.current) return;
    const p = placed.nodes.get(current); if (!p) return;
    const W = box.current.clientWidth, H = box.current.clientHeight;
    const sx = view.x + p.x * view.k, sy = view.y + p.y * view.k;
    if (sx < 20 || sy < 20 || sx + p.w * view.k > W - 20 || sy + p.h * view.k > H - 20) { manual(); setView(v => ({ ...v, x: W / 2 - (p.x + p.w / 2) * v.k, y: H / 2 - (p.y + p.h / 2) * v.k })); }
  }, [current, placed]);

  const idx = tree ? index(tree) : null;
  const orderOf = (uid: string) => { const par = idx?.parent.get(uid); return par ? idx!.byUid.get(par)!.children.findIndex(c => c.uid === uid) : 0; };
  const select = (uid: string | null, extend = false) => setSelected(s => (uid === null ? [] : extend ? (s.includes(uid) ? s.filter(x => x !== uid) : [...s, uid]) : [uid]));
  const create = async (parent: string, order: number) => {
    if (virtual(parent)) return;
    const uid = api.util.generateUID();
    await api.data.block.create({ location: { 'parent-uid': parent, order }, block: { uid, string: '' } });
    if (collapsed.has(parent)) await api.data.block.update({ block: { uid: parent, open: true } });
    select(uid); setEditing({ ...startEdit(uid, ''), fresh: true });
  };
  const commit = async (cancel = false) => {
    // Focusing the canvas blurs the text box, which calls this again: end the edit first, so Escape stays a cancel.
    if (!edit.current) return;
    const ended = edit.current, { uid, draft, fresh } = ended; setEditing(null); box.current?.focus();
    const live = liveString(api, uid) ?? (fresh ? '' : undefined);
    if (cancel || !draft.trim()) {
      // A new node that stayed empty goes again, unless something was written to it elsewhere.
      if (fresh && !live && !api.pull('[{:block/children [:block/uid]}]', [':block/uid', uid])?.[':block/children']?.length) await api.data.block.delete({ block: { uid } });
      return;
    }
    const { write, conflict } = finishEdit(ended, live);
    if (write !== undefined) await api.data.block.update({ block: { uid, string: write } });
    if (conflict === undefined) return;
    if (live === undefined) { ctx.toast(t('这个块已经不在了，你的修改没有保存。', 'This block no longer exists, so your edit was not saved.'), 'warning'); return; }
    ctx.toast(t('编辑期间这个块在别处有改动，所以没有覆盖它。', 'This block changed elsewhere while you were editing, so it was not overwritten.'), 'warning', {
      text: t('用我的版本…', 'Use my version…'), icon: 'edit',
      onClick: () => { const now = liveString(api, uid); if (now !== undefined) void ctx.writes.review(t('改为我编辑的内容', 'Replace with my edit'), now === conflict ? [] : [{ kind: 'update', uid, before: now, after: conflict }]).catch(e => ctx.toast(String(e instanceof Error ? e.message : e), 'danger')); },
    }, 20000);
  };
  const beginEdit = (uid: string) => {
    if (virtual(uid) || !tree) return;
    if (uid === tree.uid && rootIsPage) { ctx.toast(t('页面标题请在页面上修改。', 'Rename the page from its title.')); return; }
    const live = liveString(api, uid); if (live !== undefined) setEditing({ ...startEdit(uid, live, uid === tree.uid), fresh: false });
  };
  const remove = async (uids: string[]) => {
    const real = tree ? topmost(tree, uids).filter(u => u !== tree.uid && !virtual(u) && idx!.byUid.has(u)) : [];
    if (!real.length || !placed) return;
    const after = idx!.parent.get(real[0]) ?? tree!.uid;
    const plainDelete = real.length === 1 && !idx!.byUid.get(real[0])!.children.length;
    if (plainDelete) { await api.data.block.delete({ block: { uid: real[0] } }); select(after); return; }
    // Where the blocks are in the outline: in the linked-references map, a page heading is not their real parent.
    const places = real.flatMap(u => { const p = api.pull('[:block/order {:block/_children [:block/uid]}]', [':block/uid', u]), parent = p?.[':block/_children']?.[0]?.[':block/uid']; return parent ? [{ uid: u, parent: parent as string, order: (p[':block/order'] ?? 0) as number }] : []; });
    const changes = deletionOrder(places).map(({ uid, parent, order }) => ({ kind: 'delete' as const, parent, order, snapshot: ctx.writes.snapshot(uid)! })).filter(c => c.snapshot);
    if (await ctx.writes.review(real.length > 1 ? t(`删除 ${real.length} 个分支`, `Delete ${real.length} branches`) : t('删除分支', 'Delete branch'), changes)) select(after);
  };
  const toggle = async (uid: string) => {
    if (virtual(uid) || source === 'refs') { const c = new Set(collapsed); c.has(uid) ? c.delete(uid) : c.add(uid); setCollapsed(c); return; }
    await api.data.block.update({ block: { uid, open: collapsed.has(uid) } });
  };
  const setAll = async (level: number | null) => {
    if (!tree) return;
    const want = new Set<string>();
    if (level !== null) { const walk = (n: MapNode, d: number) => { if (d >= level && n.children.length) want.add(n.uid); else n.children.forEach(k => walk(k, d + 1)); }; tree.children.forEach(k => walk(k, 1)); }
    setAutoFit(true);
    if (source === 'refs') { setCollapsed(want); return; }
    const all: string[] = []; const walk = (n: MapNode) => n.children.forEach(c => { if (c.children.length) all.push(c.uid); walk(c); }); walk(tree);
    for (const u of all) if (want.has(u) !== collapsed.has(u)) await api.data.block.update({ block: { uid: u, open: !want.has(u) } });
  };
  const moveAll = async (uids: string[], parent: string, order: number | 'last') => {
    // In the linked-references map, pages are only headings of the map: nothing can move into them.
    if (virtual(parent) || !tree) return;
    let o = order;
    for (const u of topmost(tree, uids)) { if ( (u === tree.uid || within(tree, u, parent) || virtual(u))) continue; await api.data.block.move({ location: { 'parent-uid': parent, order: o }, block: { uid: u } }); if (typeof o === 'number') o++; }
  };
  const showOutline = async (onlyMap: boolean) => { await api.data.block.update({ block: { uid: rootUid, open: !onlyMap } }); };

  const onKey = async (e: React.KeyboardEvent) => {
    if (editing || !tree || !placed || !shown) return;
    if ((e.target as HTMLElement).closest(EDITABLE)) return;
    e.stopPropagation();
    const sel = primary ?? shown.uid;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); await (e.shiftKey ? api.data.redo() : api.data.undo()); return; }
    if (mod && k.toLowerCase() === 'f' || k === '/') { e.preventDefault(); setFind({ q: find?.q ?? '', i: 0 }); return; }
    if (mod && k.toLowerCase() === 'x') { e.preventDefault(); setClip(topmost(tree, selected).filter(u => u !== tree.uid && !virtual(u))); return; }
    if (mod && k.toLowerCase() === 'v') { e.preventDefault(); if (clip.length) { await moveAll(clip, sel, 'last'); setClip([]); } return; }
    if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); const tgt = reorderTarget(tree, sel, k === 'ArrowUp' ? -1 : 1); if (tgt) await moveAll([sel], tgt.parent, tgt.order); return; }
    if (k.startsWith('Arrow')) {
      e.preventDefault();
      const dirKey = direction === 'down' ? ({ ArrowUp: 'ArrowLeft', ArrowDown: 'ArrowRight', ArrowLeft: 'ArrowUp', ArrowRight: 'ArrowDown' } as Record<string, string>)[k] : k;
      const next = neighbour(shown, placed, sel, dirKey as any);
      // Shift extends the selection while moving among siblings.
      const sibling = direction === 'down' ? /Left|Right/.test(k) : /Up|Down/.test(k);
      if (e.shiftKey && sibling) setSelected(s => [...s.filter(x => x !== next), ...(s.length ? [] : [sel]), next]); else select(next);
      return;
    }
    if (k === 'Enter') { e.preventDefault(); const par = idx!.parent.get(sel); if (par && sel !== shown.uid) await create(par, orderOf(sel) + 1); else await create(sel, idx!.byUid.get(sel)!.children.length); return; }
    if (k === 'Tab' && e.shiftKey) { e.preventDefault(); const par = idx!.parent.get(sel); const grand = par ? idx!.parent.get(par) : null; if (grand) await moveAll([sel], grand, orderOf(par!) + 1); return; }
    if (k === 'Tab') { e.preventDefault(); await create(sel, idx!.byUid.get(sel)!.children.length); return; }
    if (k === 'F2') { e.preventDefault(); if (primary) beginEdit(primary); return; }
    if (k === ' ') { e.preventDefault(); if (idx!.byUid.get(sel)?.children.length) await toggle(sel); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); await remove(selected.length ? selected : [sel]); return; }
    if (k.toLowerCase() === 'f' && !mod) { e.preventDefault(); setFocus(focus === sel || sel === tree.uid ? null : sel); setAutoFit(true); return; }
    if (k === '?') { e.preventDefault(); openShortcuts(); return; }
    if (k === 'Escape') { if (find) setFind(null); else if (clip.length) setClip([]); else if (focus) { setFocus(null); setAutoFit(true); } else select(null); }
  };
  const openShortcuts = () => (window as any).roamSuiteMindmap?.shortcuts?.();

  // Pointer: drag nodes onto another to reparent (Alt: as next sibling); drag the background to pan.
  const onPointerDown = (e: React.PointerEvent, uid?: string) => {
    if (e.button !== 0 || editing) return;
    if ((e.target as HTMLElement).closest(`a, .rm-page-ref, button, ${EDITABLE}`)) return;
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, view };
    const moving = uid && selected.includes(uid) ? selected : uid ? [uid] : [];
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return; moved = true;
      if (!uid || uid === shown?.uid || virtual(uid)) { manual(); setView({ ...start.view, x: start.view.x + dx, y: start.view.y + dy }); return; }
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('.rmm-node')?.dataset.uid ?? null;
      setDrag({ uids: moving, x: ev.clientX, y: ev.clientY, over: over && tree && !virtual(over) && !moving.some(m => within(tree, m, over)) ? over : null });
    };
    const up = async (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      box.current?.focus(); // keep ⌘Z and arrows working right after a drag (seen in Roam)
      if (!moved) { if (uid) { select(uid, ev.shiftKey); if (ev.metaKey || ev.ctrlKey) void api.ui.rightSidebar.addWindow({ window: { type: 'block', 'block-uid': uid } }); } else select(null); return; }
      setDrag(d => {
        if (d?.over && tree) {
          const target = d.over;
          if (ev.altKey && idx!.parent.get(target)) void moveAll(d.uids, idx!.parent.get(target)!, orderOf(target) + 1);
          else void moveAll(d.uids, target, 'last');
        }
        return null;
      });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!full && !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault(); e.stopPropagation(); manual();
    const r = box.current!.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
    const k = Math.min(3, Math.max(0.15, view.k * Math.exp(-e.deltaY * 0.0015)));
    setView({ k, x: px - (px - view.x) * (k / view.k), y: py - (py - view.y) * (k / view.k) });
  };
  const zoom = (f: number) => { if (!box.current) return; manual(); const W = box.current.clientWidth / 2, H = box.current.clientHeight / 2; const k = Math.min(3, Math.max(0.15, view.k * f)); setView({ k, x: W - (W - view.x) * (k / view.k), y: H - (H - view.y) * (k / view.k) }); };

  if (!tree || !shown) return <div className="rmm-empty">{t('找不到这个块或页面。', 'This block or page no longer exists.')}</div>;
  const exportName = plain(tree.text).slice(0, 60) || 'mindmap';
  const exportColors = { fg: getComputedStyle(box.current ?? document.body).color, line: ctx.dark() ? '#5c7080' : '#a7b6c2', node: ctx.dark() ? '#30404d' : '#ffffff', border: ctx.dark() ? '#5c7080' : '#ced9e0' };
  const hue = (uid: string) => { const b = branches.get(uid) ?? -1; return b < 0 || !colors ? undefined : BRANCH[b % BRANCH.length]; };
  const exportMenu = (
    <BPMenu>
      <BPMenuItem icon="clipboard" text={t('复制为 Markdown', 'Copy as Markdown')} onClick={() => { void navigator.clipboard.writeText(toMarkdown(shownRoot!)); ctx.toast(t('已复制。', 'Copied.'), 'success'); }} />
      <BPMenuItem icon="document" text="OPML (.opml)" onClick={() => downloadText(`${exportName}.opml`, toOpml(shownRoot!), 'text/x-opml')} />
      <BPMenuItem icon="media" text="SVG" onClick={() => placed && downloadText(`${exportName}.svg`, toSvg(shown, placed, exportColors), 'image/svg+xml')} />
      <BPMenuItem icon="media" text="PNG" onClick={() => placed && void downloadPng(`${exportName}.png`, toSvg(shown, placed, exportColors))} />
    </BPMenu>
  );
  const layoutMenu = (
    <BPMenu>
      {([['right', 'arrow-right', '向右展开', 'To the right'], ['balanced', 'arrows-horizontal', '两侧展开', 'Both sides'], ['down', 'diagram-tree', '向下（组织结构图）', 'Top-down (org chart)']] as const).map(([d, icon, zh, en]) => (
        <BPMenuItem key={d} icon={icon} text={t(zh, en)} active={direction === d} onClick={() => { setDirection(d); savePrefs({ direction: d }); setAutoFit(true); }} />
      ))}
      <MenuDivider />
      <BPMenuItem icon="tint" text={t('分支配色', 'Branch colours')} labelElement={colors ? <Icon icon="tick" /> : undefined} onClick={() => { setColors(!colors); savePrefs({ colors: !colors }); }} />
    </BPMenu>
  );
  const moreMenu = (
    <BPMenu>
      <BPMenuItem icon="expand-all" text={t('全部展开', 'Expand all')} onClick={() => void setAll(null)} />
      <BPMenuItem icon="collapse-all" text={t('只看第一层', 'First level only')} onClick={() => void setAll(1)} />
      <BPMenuItem icon="locate" text={t('聚焦所选分支', 'Focus the selected branch')} label="F" disabled={!primary || primary === tree.uid} onClick={() => { setFocus(primary); setAutoFit(true); }} />
      {!full && source === 'block' && <BPMenuItem icon={rootOpen ? 'eye-off' : 'eye-open'} text={rootOpen ? t('只显示脑图（收起下方大纲）', 'Show the map only (fold the outline below)') : t('同时显示下方大纲', 'Show the outline below too')} onClick={() => void showOutline(rootOpen)} />}
      {full && source === 'block' && <BPMenuItem icon="list-columns" text={outline ? t('隐藏大纲', 'Hide the outline') : t('大纲与脑图并排', 'Outline beside the map')} onClick={() => setOutline(!outline)} />}
      <MenuDivider />
      <BPMenuItem icon="key-command" text={t('快捷键', 'Keyboard shortcuts')} label="?" onClick={openShortcuts} />
    </BPMenu>
  );
  const tip = (content: string, el: React.ReactElement) => <BPTooltip content={content} hoverOpenDelay={350} position={Position.BOTTOM}>{el}</BPTooltip>;
  const vertical = !!placed?.vertical;

  const canvas = (
    <div className="rmm-canvas" ref={box} tabIndex={0} onKeyDown={onKey} onWheel={onWheel} onPointerDown={e => onPointerDown(e)}
      onScroll={e => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; } /* focusing the edit box scrolled the clipped canvas (seen in Roam) */}
      aria-label={t('思维导图。方向键移动，Enter 新增同级，Tab 新增子级，F2 编辑，空格折叠，Delete 删除，? 查看全部快捷键。', 'Mind map. Arrows move, Enter adds a sibling, Tab a child, F2 edits, Space folds, Delete removes, ? lists every shortcut.')}
      style={full ? undefined : { height: boxH }}>
      <div className="rmm-stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, opacity: measured || shownOnce.current ? 1 : 0 }}>
        {placed && <svg className="rmm-links" width={placed.width} height={placed.height}>
          {placed.links.map(l => {
            const a = placed.nodes.get(l.from)!, b = placed.nodes.get(l.to)!;
            const d = b.stacked
              ? `M${a.x + 9},${a.y + a.h} V${b.y + b.h / 2} H${b.x}`
              : vertical
              ? (() => { const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y, my = (y1 + y2) / 2; return `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`; })()
              : (() => { const x1 = b.side === 1 ? a.x + a.w : a.x, y1 = a.y + a.h / 2, x2 = b.side === 1 ? b.x : b.x + b.w, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2; return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`; })();
            return <path key={l.to} d={d} style={hue(l.to) ? { stroke: hue(l.to) } : undefined} className={b.depth === 1 ? 'is-trunk' : undefined} />;
          })}
        </svg>}
        {[...index(shown).byUid.values()].map(n => {
          const p = placed!.nodes.get(n.uid)!; const real = idx!.byUid.get(n.uid) ?? n;
          const kids = real.children.length; const isRoot = n.uid === shown.uid;
          const cls = ['rmm-node', `rmm-d${Math.min(p.depth, 3)}`, isRoot && 'rmm-is-root', selected.includes(n.uid) && 'rmm-selected', n.uid === primary && 'rmm-primary', drag?.over === n.uid && 'rmm-drop', drag?.uids.includes(n.uid) && 'rmm-dragging', clip.includes(n.uid) && 'rmm-cut', matches.includes(n.uid) && 'rmm-match', current === n.uid && 'rmm-match-current', virtual(n.uid) && 'rmm-virtual'].filter(Boolean).join(' ');
          return (
            <div key={n.uid} data-uid={n.uid} className={cls} style={{ left: p.x, top: p.y, ...(hue(n.uid) ? { ['--b' as any]: hue(n.uid) } : {}) }}
              onPointerDown={e => onPointerDown(e, n.uid)}
              onDoubleClick={e => { e.stopPropagation(); if (!(e.target as HTMLElement).closest(EDITABLE)) beginEdit(n.uid); }}>
              {editing?.uid === n.uid
                ? <textarea className={`${Classes.INPUT} rmm-edit`} autoFocus value={editing.draft} rows={Math.max(1, editing.draft.split('\n').length)}
                    onChange={e => setEditing({ ...editing, draft: e.target.value })} onBlur={() => void commit()} onPointerDown={e => e.stopPropagation()}
                    onKeyDown={e => { e.stopPropagation(); if (e.nativeEvent.isComposing || e.keyCode === 229) return; /* the input method uses this key */ if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void commit(); } if (e.key === 'Escape') { e.preventDefault(); void commit(true); } }} />
                : <NodeLabel ctx={ctx} text={isRoot && n.uid === tree.uid ? tree.text : rootLabel(n.text) || n.text} onSize={s => onSize(n.uid, s)} />}
              {kids > 0 && !isRoot && <button type="button" className={`rmm-fold rmm-fold-${vertical ? (placed!.nodes.get(real.children[0]?.uid ?? '')?.stacked ? 'bl' : 'b') : p.side === 1 ? 'r' : 'l'}`} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); void toggle(n.uid); }} aria-label={collapsed.has(n.uid) ? t(`展开 ${kids} 个子节点`, `Expand ${kids} children`) : t('折叠', 'Collapse')}>{collapsed.has(n.uid) ? kids : '−'}</button>}
            </div>
          );
        })}
      </div>
      {drag && <div className="rmm-ghost" style={{ left: drag.x + 14, top: drag.y + 10 }}>{drag.uids.length > 1 ? t(`${drag.uids.length} 个节点`, `${drag.uids.length} nodes`) : plain(idx!.byUid.get(drag.uids[0])?.text ?? '').slice(0, 32)}</div>}
    </div>
  );

  return (
    <div className={`rmm ${full ? 'rmm-full' : 'rmm-inline'}${colors ? ' rmm-colors' : ''} dont-unfocus-block`} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
      {full && <div className="rmm-head">
        <BPButton minimal icon="arrow-left" onClick={() => void ctx.navigate(source === 'refs' ? rootUid : rootUid)}>{t('返回大纲', 'Back to outline')}</BPButton>
        <h2>{plain(tree.text)}{source === 'refs' && <span className="rmm-head-tag">{t('被引用', 'Linked references')}</span>}</h2>
        <span className="rmm-head-hint"><Keys keys="Enter" /> {t('同级', 'sibling')} <Keys keys="Tab" /> {t('子级', 'child')} <Keys keys="F2" /> {t('编辑', 'edit')} <Keys keys="F" /> {t('聚焦', 'focus')} <Keys keys="?" /> {t('全部快捷键', 'all shortcuts')}</span>
      </div>}
      <div className="rmm-bar">
        {focused && <div className="rmm-crumbs">{focused.path.map((n, i) => <React.Fragment key={n.uid}>{i > 0 && <Icon icon="chevron-right" iconSize={12} />}<button type="button" onClick={() => { setFocus(i === 0 ? null : n.uid); setAutoFit(true); }}>{plain(i === 0 ? tree.text : n.text).slice(0, 24) || '·'}</button></React.Fragment>)}<button type="button" className="rmm-crumb-x" onClick={() => { setFocus(null); setAutoFit(true); }} aria-label={t('退出聚焦', 'Leave focus')}><Icon icon="cross" iconSize={12} /></button></div>}
        {find && <div className="rmm-find"><Icon icon="search" iconSize={12} /><input autoFocus value={find.q} placeholder={t('在图中查找', 'Find in map')} onChange={e => setFind({ q: e.target.value, i: 0 })} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') setFind({ q: find.q, i: find.i + (e.shiftKey ? -1 + matches.length : 1) }); if (e.key === 'Escape') { setFind(null); box.current?.focus(); } }} /><span className="rmm-find-n">{find.q ? `${matches.length ? (find.i % matches.length) + 1 : 0}/${matches.length}` : ''}</span></div>}
        <div className="rmm-tools">
          {tip(t('适应窗口', 'Fit'), <Button small minimal icon="zoom-to-fit" onClick={() => { setAutoFit(true); fit(); }} />)}
          {tip(t('缩小', 'Zoom out'), <Button small minimal icon="zoom-out" onClick={() => zoom(1 / 1.25)} />)}
          {tip(t('放大', 'Zoom in'), <Button small minimal icon="zoom-in" onClick={() => zoom(1.25)} />)}
          <span className="rmm-sep" />
          {tip(t('查找（/）', 'Find (/)'), <Button small minimal icon="search" onClick={() => setFind({ q: '', i: 0 })} />)}
          <BPPopover content={layoutMenu} position={Position.BOTTOM_RIGHT}>{tip(t('布局与配色', 'Layout and colours'), <Button small minimal icon={direction === 'down' ? 'diagram-tree' : direction === 'balanced' ? 'arrows-horizontal' : 'arrow-right'} />)}</BPPopover>
          {tip(t('撤销（⌘Z）', 'Undo (⌘Z)'), <Button small minimal icon="undo" onClick={() => void api.data.undo()} />)}
          <BPPopover content={moreMenu} position={Position.BOTTOM_RIGHT}><Button small minimal icon="more" aria-label={t('更多', 'More')} /></BPPopover>
        </div>
        <div className="rmm-pinned">
          <BPPopover content={exportMenu} position={Position.BOTTOM_RIGHT}><Button small minimal icon="export" text={t('导出', 'Export')} /></BPPopover>
          {onOpenFull && tip(t('全屏打开', 'Open full screen'), <Button small minimal icon="maximize" onClick={onOpenFull} />)}
        </div>
      </div>
      {full && outline ? <div className="rmm-split"><OutlinePane ctx={ctx} uid={rootUid} />{canvas}</div> : canvas}
    </div>
  );
}

/** Roam's own outline beside the map: edits on either side show up on the other. */
function OutlinePane({ ctx, uid }: { ctx: Ctx; uid: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const isPage = !!ctx.api.pull('[:node/title]', [':block/uid', uid])?.[':node/title'];
    (isPage ? ctx.api.ui.components.renderPage : ctx.api.ui.components.renderBlock)({ uid, el, ...(isPage ? { 'hide-mentions?': true } : {}) });
    return () => { try { ctx.api.ui.components.unmountNode({ el }); } catch { /* gone */ } };
  }, [uid]);
  return <div className="rmm-outline" ref={ref} />;
}
