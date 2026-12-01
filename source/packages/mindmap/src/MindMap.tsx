// The living mind map: a view of real blocks that can be edited in place.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, ButtonGroup, Classes, Menu, MenuItem, Popover, Position, Tooltip } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { fromPull, index, layout, neighbour, plain, rootLabel, toMarkdown, toOpml, visible, within } from './model.ts';
import type { Direction, Layout, MapNode, Size } from './model.ts';
import { downloadPng, downloadText, toSvg } from './export.ts';

const PULL = '[:block/uid :block/string :node/title :block/order {:block/children ...}]';
const BPMenuItem = MenuItem as unknown as React.ComponentType<any>;
const BPPopover = Popover as unknown as React.ComponentType<any>;
const BPTooltip = Tooltip as unknown as React.ComponentType<any>;
const BPButtonGroup = ButtonGroup as unknown as React.ComponentType<any>;
const BPMenu = Menu as unknown as React.ComponentType<any>;

function NodeLabel({ ctx, text, onSize }: { ctx: Ctx; text: string; onSize(s: Size): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!; el.innerHTML = '';
    if (text.trim()) ctx.api.ui.components.renderString({ el, string: text }); else el.textContent = ' ';
    return () => { try { ctx.api.ui.components.unmountNode({ el }); } catch { /* not mounted */ } };
  }, [text]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const report = () => onSize({ w: Math.ceil(el.offsetWidth) + 22, h: Math.ceil(el.offsetHeight) + 12 });
    report();
    const ro = new ResizeObserver(report); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="rmm-label" />;
}

export interface MindMapProps { ctx: Ctx; rootUid: string; full?: boolean; onOpenFull?(): void }
const BPButton = Button as unknown as React.ComponentType<any>;

export function MindMap({ ctx, rootUid, full, onOpenFull }: MindMapProps) {
  const t = ctx.t;
  const [tree, setTree] = useState<MapNode | null>(null);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const prefKey = `map-${rootUid}`;
  const prefs = ctx.settings.get<{ collapsed: string[]; direction: Direction }>(prefKey, { collapsed: [], direction: 'right' });
  const [collapsed, setCollapsed] = useState(new Set(prefs.collapsed));
  const [direction, setDirection] = useState<Direction>(prefs.direction);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ uid: string; draft: string; fresh: boolean } | null>(null);
  const [view, setView] = useState({ x: 16, y: 16, k: 1 });
  const [drag, setDrag] = useState<{ uid: string; x: number; y: number; over: string | null } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const reload = useCallback(() => {
    const p = ctx.api.pull(PULL, [':block/uid', rootUid]);
    if (!p) { setTree(null); return; }
    const root = fromPull(p);
    root.text = p[':node/title'] ?? rootLabel(root.text);
    setTree(root);
  }, [rootUid]);
  useEffect(() => {
    reload();
    let timer = 0;
    const cb = () => { clearTimeout(timer); timer = window.setTimeout(reload, 120); };
    const eid = `[:block/uid "${rootUid}"]`;
    ctx.api.data.addPullWatch(PULL, eid, cb);
    return () => { clearTimeout(timer); ctx.api.data.removePullWatch(PULL, eid, cb); };
  }, [rootUid]);
  const savePrefs = (c: Set<string>, d: Direction) => void ctx.settings.set(prefKey, { collapsed: [...c], direction: d });

  const shown = useMemo(() => tree && visible(tree, collapsed), [tree, collapsed]);
  const sizeOf = (uid: string): Size => sizes[uid] ?? { w: 80, h: 30 };
  const placed: Layout | null = useMemo(() => shown && layout(shown, sizeOf, direction), [shown, sizes, direction]);
  const measured = shown ? [...index(shown).byUid.keys()].every(u => sizes[u]) : false;
  // Hide only until the first full measurement; later additions must not blank the map (seen in Roam).
  const shownOnce = useRef(false); if (measured) shownOnce.current = true;
  const onSize = useCallback((uid: string, s: Size) => setSizes(prev => (prev[uid]?.w === s.w && prev[uid]?.h === s.h ? prev : { ...prev, [uid]: s })), []);

  // Keep fitting while Roam finishes rendering labels; stop once the user zooms or pans.
  const [autoFit, setAutoFit] = useState(true);
  const [boxH, setBoxH] = useState(260);
  const fit = useCallback(() => {
    if (!placed || !box.current) return;
    const W = box.current.clientWidth;
    // Inline maps stay readable (≥ 0.8): a wide map scrolls by dragging instead of shrinking text.
    let k = Math.min(1.1, Math.max(full ? 0.2 : 0.7, (W - 32) / placed.width));
    let H = box.current.clientHeight;
    if (!full) { H = Math.min(560, Math.max(220, placed.height * k + 56)); k = Math.max(0.7, Math.min(k, (H - 56) / placed.height)); setBoxH(H); }
    else k = Math.min(k, (H - 32) / placed.height);
    // When the map is wider than the box, keep the root in view rather than the left edge.
    const root = placed.nodes.get(tree!.uid)!;
    const x = placed.width * k <= W - 32 ? (W - placed.width * k) / 2 : Math.min(16, Math.max(W - 16 - placed.width * k, W / 2 - (root.x + root.w / 2) * k));
    setView({ k, x, y: (H - placed.height * k) / 2 + (full ? 0 : 14) });
  }, [placed, full, tree]);
  useEffect(() => { if (measured && autoFit) fit(); }, [measured, autoFit, fit]);
  const manual = () => setAutoFit(false);

  const api = ctx.api;
  const create = async (parent: string, order: number) => {
    const uid = api.util.generateUID();
    await api.data.block.create({ location: { 'parent-uid': parent, order }, block: { uid, string: '' } });
    if (collapsed.has(parent)) { const c = new Set(collapsed); c.delete(parent); setCollapsed(c); savePrefs(c, direction); }
    setSelected(uid); setEditing({ uid, draft: '', fresh: true });
  };
  const idx = tree ? index(tree) : null;
  const orderOf = (uid: string) => { const par = idx?.parent.get(uid); return par ? idx!.byUid.get(par)!.children.findIndex(c => c.uid === uid) : 0; };
  const commit = async (cancel = false) => {
    if (!editing) return;
    const { uid, draft, fresh } = editing; setEditing(null); box.current?.focus();
    if (cancel || !draft.trim()) { if (fresh) await api.data.block.delete({ block: { uid } }); return; }
    if (draft !== idx?.byUid.get(uid)?.text) await api.data.block.update({ block: { uid, string: draft } });
  };
  const remove = async (uid: string) => {
    if (!tree || uid === tree.uid) return;
    const node = idx!.byUid.get(uid)!; const parent = idx!.parent.get(uid)!;
    const next = neighbour(tree, placed!, uid, 'ArrowDown') !== uid ? neighbour(tree, placed!, uid, 'ArrowDown') : parent;
    if (node.children.length) {
      const snapshot = ctx.writes.snapshot(uid); if (!snapshot) return;
      if (await ctx.writes.review(t('删除分支', 'Delete branch'), [{ kind: 'delete', parent, order: orderOf(uid), snapshot }])) setSelected(next);
    } else { await api.data.block.delete({ block: { uid } }); setSelected(next); }
  };
  const toggle = (uid: string) => { const c = new Set(collapsed); c.has(uid) ? c.delete(uid) : c.add(uid); setCollapsed(c); savePrefs(c, direction); };
  const setAll = (level: number | null) => {
    if (!tree) return; const c = new Set<string>();
    if (level !== null) { const walk = (n: MapNode, d: number) => { if (d >= level && n.children.length) c.add(n.uid); else n.children.forEach(k => walk(k, d + 1)); }; tree.children.forEach(k => walk(k, 1)); }
    setCollapsed(c); savePrefs(c, direction); setAutoFit(true);
  };

  const onKey = async (e: React.KeyboardEvent) => {
    if (editing || !tree || !placed) return;
    e.stopPropagation();
    const sel = selected ?? tree.uid;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); await (e.shiftKey ? api.data.redo() : api.data.undo()); return; }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); setSelected(neighbour(tree, placed, sel, e.key as any)); return; }
    if (e.key === 'Enter') { e.preventDefault(); const par = idx!.parent.get(sel); if (par) await create(par, orderOf(sel) + 1); else await create(sel, idx!.byUid.get(sel)!.children.length); return; }
    if (e.key === 'Tab') { e.preventDefault(); await create(sel, idx!.byUid.get(sel)!.children.length); return; }
    if (e.key === 'F2') { e.preventDefault(); setEditing({ uid: sel, draft: idx!.byUid.get(sel)!.text, fresh: false }); return; }
    if (e.key === ' ') { e.preventDefault(); if (idx!.byUid.get(sel)!.children.length) toggle(sel); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); await remove(sel); return; }
    if (e.key === 'Escape') { setSelected(null); }
  };

  // Pointer: drag a node onto another to reparent (Alt: as next sibling); drag the background to pan.
  const onPointerDown = (e: React.PointerEvent, uid?: string) => {
    if (e.button !== 0 || editing) return;
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, view };
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 5) return; moved = true;
      if (!uid || uid === tree?.uid) { manual(); setView({ ...start.view, x: start.view.x + dx, y: start.view.y + dy }); return; }
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('.rmm-node')?.dataset.uid ?? null;
      setDrag({ uid, x: ev.clientX, y: ev.clientY, over: over && tree && !within(tree, uid, over) ? over : null });
    };
    const up = async (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      if (!moved) { if (uid) { setSelected(uid); if (ev.shiftKey) void api.ui.rightSidebar.addWindow({ window: { type: 'block', 'block-uid': uid } }); } box.current?.focus(); return; }
      box.current?.focus(); // keep ⌘Z and arrows working right after a drag (seen in Roam)
      setDrag(d => {
        if (d?.over && tree) {
          const target = d.over;
          if (ev.altKey && idx!.parent.get(target)) void api.data.block.move({ location: { 'parent-uid': idx!.parent.get(target)!, order: orderOf(target) + 1 }, block: { uid: d.uid } });
          else void api.data.block.move({ location: { 'parent-uid': target, order: 'last' }, block: { uid: d.uid } });
          setSelected(d.uid);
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

  if (!tree) return <div className="rmm-empty">{t('找不到这个块或页面。', 'This block or page no longer exists.')}</div>;
  const exportName = plain(tree.text).slice(0, 60) || 'mindmap';
  const colors = { fg: getComputedStyle(box.current ?? document.body).color, line: ctx.dark() ? '#5c7080' : '#a7b6c2', node: ctx.dark() ? '#30404d' : '#ffffff', border: ctx.dark() ? '#5c7080' : '#ced9e0' };
  const exportMenu = (
    <BPMenu>
      <BPMenuItem icon="clipboard" text={t('复制为 Markdown', 'Copy as Markdown')} onClick={() => { void navigator.clipboard.writeText(toMarkdown(tree)); ctx.toast(t('已复制。', 'Copied.'), 'success'); }} />
      <BPMenuItem icon="document" text="OPML (.opml)" onClick={() => downloadText(`${exportName}.opml`, toOpml(tree), 'text/x-opml')} />
      <BPMenuItem icon="media" text="SVG" onClick={() => placed && downloadText(`${exportName}.svg`, toSvg(shown!, placed, colors), 'image/svg+xml')} />
      <BPMenuItem icon="media" text="PNG" onClick={() => placed && void downloadPng(`${exportName}.png`, toSvg(shown!, placed, colors))} />
    </BPMenu>
  );
  return (
    <div className={`rmm ${full ? 'rmm-full' : 'rmm-inline'} dont-unfocus-block`} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
      {full && <div className="rmm-head"><BPButton minimal icon="arrow-left" onClick={() => void ctx.navigate(rootUid)}>{t('返回大纲', 'Back to outline')}</BPButton><h2 className={Classes.HEADING}>{plain(tree.text)}</h2><span className={Classes.TEXT_MUTED}>{t('方向键移动 · Enter 同级 · Tab 子级 · F2 编辑 · 拖动改层级', 'Arrows move · Enter sibling · Tab child · F2 edit · drag to reparent')}</span></div>}
      <div className="rmm-toolbar">
        <BPButtonGroup minimal>
          <BPTooltip content={direction === 'right' ? t('两侧布局', 'Both sides') : t('向右布局', 'To the right')}><Button small icon={direction === 'right' ? 'arrows-horizontal' : 'arrow-right'} onClick={() => { const d = direction === 'right' ? 'balanced' : 'right'; setDirection(d); savePrefs(collapsed, d); setAutoFit(true); }} /></BPTooltip>
          <BPTooltip content={t('全部展开', 'Expand all')}><Button small icon="expand-all" onClick={() => setAll(null)} /></BPTooltip>
          <BPTooltip content={t('只看第一层', 'First level only')}><Button small icon="collapse-all" onClick={() => setAll(1)} /></BPTooltip>
          <BPTooltip content={t('适应窗口', 'Fit')}><Button small icon="zoom-to-fit" onClick={() => { setAutoFit(true); fit(); }} /></BPTooltip>
          <BPTooltip content={t('缩小', 'Zoom out')}><Button small icon="zoom-out" onClick={() => zoom(1 / 1.25)} /></BPTooltip>
          <BPTooltip content={t('放大', 'Zoom in')}><Button small icon="zoom-in" onClick={() => zoom(1.25)} /></BPTooltip>
          <BPTooltip content={t('撤销（⌘Z）', 'Undo (⌘Z)')}><Button small icon="undo" onClick={() => void api.data.undo()} /></BPTooltip>
          <BPPopover content={exportMenu} position={Position.BOTTOM_RIGHT}><Button small icon="export" text={t('导出', 'Export')} /></BPPopover>
          {onOpenFull && <BPTooltip content={t('全屏打开', 'Open full screen')}><Button small icon="maximize" onClick={onOpenFull} /></BPTooltip>}
        </BPButtonGroup>
      </div>
      <div className="rmm-canvas" ref={box} tabIndex={0} onKeyDown={onKey} onWheel={onWheel} onPointerDown={e => onPointerDown(e)}
        onScroll={e => { e.currentTarget.scrollLeft = 0; e.currentTarget.scrollTop = 0; } /* focusing the edit box scrolled the clipped canvas (seen in Roam) */}
        aria-label={t('思维导图。方向键移动，Enter 新增同级，Tab 新增子级，F2 编辑，空格折叠，Delete 删除。', 'Mind map. Arrows move, Enter adds a sibling, Tab a child, F2 edits, Space folds, Delete removes.')}
        style={full ? undefined : { height: boxH }}>
        <div className="rmm-stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, opacity: measured || shownOnce.current ? 1 : 0 }}>
          {placed && <svg className="rmm-links" width={placed.width} height={placed.height}>
            {placed.links.map(l => { const a = placed.nodes.get(l.from)!, b = placed.nodes.get(l.to)!; const x1 = b.side === 1 ? a.x + a.w : a.x, y1 = a.y + a.h / 2, x2 = b.side === 1 ? b.x : b.x + b.w, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
              return <path key={l.to} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} />; })}
          </svg>}
          {shown && [...index(shown).byUid.values()].map(n => {
            const p = placed!.nodes.get(n.uid)!; const real = idx!.byUid.get(n.uid)!;
            const kids = real.children.length; const isRoot = n.uid === tree.uid;
            return (
              <div key={n.uid} data-uid={n.uid} className={`rmm-node${isRoot ? ' rmm-root' : ''}${selected === n.uid ? ' rmm-selected' : ''}${drag?.over === n.uid ? ' rmm-drop' : ''}${drag?.uid === n.uid ? ' rmm-dragging' : ''}`}
                style={{ left: p.x, top: p.y, minWidth: 40 }}
                onPointerDown={e => onPointerDown(e, n.uid)}
                onDoubleClick={e => { e.stopPropagation(); if (!isRoot || !real.text.includes('{{')) setEditing({ uid: n.uid, draft: real.text, fresh: false }); }}>
                {editing?.uid === n.uid
                  ? <textarea className={`${Classes.INPUT} rmm-edit`} autoFocus value={editing.draft} rows={Math.max(1, editing.draft.split('\n').length)}
                      onChange={e => setEditing({ ...editing, draft: e.target.value })} onBlur={() => void commit()} onPointerDown={e => e.stopPropagation()}
                      onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void commit(); } if (e.key === 'Escape') { e.preventDefault(); void commit(true); } }} />
                  : <NodeLabel ctx={ctx} text={isRoot ? tree.text : n.text} onSize={s => onSize(n.uid, s)} />}
                {kids > 0 && !isRoot && <button type="button" className={`rmm-fold rmm-fold-${p.side === 1 ? 'r' : 'l'}`} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); toggle(n.uid); }} aria-label={collapsed.has(n.uid) ? t(`展开 ${kids} 个子节点`, `Expand ${kids} children`) : t('折叠', 'Collapse')}>{collapsed.has(n.uid) ? kids : '−'}</button>}
              </div>
            );
          })}
        </div>
        {drag && <div className="rmm-ghost" style={{ left: drag.x + 12, top: drag.y + 8 }}>{plain(idx!.byUid.get(drag.uid)?.text ?? '').slice(0, 40)}</div>}
      </div>
    </div>
  );
}
