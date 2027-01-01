// Vector PDF through the browser's print engine: Roam renders each block (math, refs, images),
// the result is typeset in an iframe with Roam's own stylesheets and printed. Text stays text.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Classes, HTMLSelect, Icon, Menu, MenuItem, NumericInput, Popover, Position, Switch } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { Dialog } from '../../core/src/v2/ui.tsx';
import { pagesFor, printText, tableIn, toMarkdownDoc } from './model.ts';
import type { DocNode } from './model.ts';
import { downloadText } from './export.ts';

export interface PrintOptions { paper: 'A4' | 'Letter'; landscape: boolean; margin: number; fontSize: number; bullets: boolean; pageNumbers: boolean; linkedRefs: boolean; respectCollapsed: boolean; hideAttributes: boolean; cover: boolean }
export const defaultPrint: PrintOptions = { paper: 'A4', landscape: false, margin: 18, fontSize: 12, bullets: true, pageNumbers: true, linkedRefs: false, respectCollapsed: false, hideAttributes: false, cover: true };
export type Source = 'page' | 'linked' | 'namespace';

interface Tree { uid: string; string: string; open: boolean; heading?: number; children: Tree[] }
const PULL = '[:block/uid :block/string :node/title :block/open :block/heading :block/order {:block/children ...}]';
const toTree = (b: any): Tree => ({ uid: b[':block/uid'], string: b[':block/string'] ?? '', open: b[':block/open'] !== false, heading: b[':block/heading'], children: [...(b[':block/children'] ?? [])].sort((x: any, y: any) => (x[':block/order'] ?? 0) - (y[':block/order'] ?? 0)).map(toTree) });
const attributeOnly = (s: string) => /^[^:\n`]+::/.test(s.trim()) && !s.includes('\n');
const sans = '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';

export const printCss = (o: PrintOptions) => `
@page{size:${o.paper}${o.landscape ? ' landscape' : ''};margin:${o.margin}mm${o.pageNumbers ? ';@bottom-center{content:counter(page) " / " counter(pages);font:10px sans-serif;color:#5c7080}' : ''}}
html,body{height:auto!important;overflow:visible!important;background:#fff!important;color:#1c2127!important}
body{margin:0;font-family:${sans}}
/* Roam's stylesheets are included for math and references; pin everything typographic (seen in Roam: headings inflated their children). */
.rmm-print,.rmm-print ul,.rmm-print li,.rmm-print .rmm-b{font-size:${o.fontSize}pt!important;line-height:1.6!important;font-weight:400!important;color:#1c2127!important;font-family:${sans}!important}
.rmm-print h1.rmm-print-title{font-size:${Math.round(o.fontSize * 2)}pt!important;font-weight:700!important;line-height:1.25!important;margin:0 0 .7em!important;letter-spacing:-.01em}
.rmm-print ul{margin:0!important;padding-left:1.4em!important;list-style:${o.bullets ? 'disc' : 'none'} outside!important}
.rmm-print ul ul{list-style-type:${o.bullets ? 'circle' : 'none'}!important}
.rmm-print>section>ul{padding-left:${o.bullets ? '1.2em' : '0'}!important}
.rmm-print li{margin:.18em 0!important;display:list-item!important}
.rmm-print li::marker{font-size:.8em;color:#8f99a8}
.rmm-print .rmm-b{break-inside:avoid;overflow-wrap:break-word;hyphens:manual}
/* Headings print as headings, without a bullet (seen in Roam PDF). */
.rmm-print li.h1,.rmm-print li.h2,.rmm-print li.h3{list-style:none!important;margin-left:-1.2em!important}
.rmm-print li.h1>.rmm-b{font-size:${Math.round(o.fontSize * 1.6)}pt!important;font-weight:700!important;margin-top:.7em}
.rmm-print li.h2>.rmm-b{font-size:${Math.round(o.fontSize * 1.35)}pt!important;font-weight:700!important;margin-top:.55em}
.rmm-print li.h3>.rmm-b{font-size:${Math.round(o.fontSize * 1.15)}pt!important;font-weight:700!important;margin-top:.4em}
.rmm-print .rmm-b strong,.rmm-print .rmm-b b{font-weight:700!important}
.rmm-print li.h1>.rmm-b,.rmm-print li.h2>.rmm-b,.rmm-print li.h3>.rmm-b{break-after:avoid}
/* A table block prints without a stray bullet at its corner (seen in Roam PDF). */
.rmm-print li.is-table{list-style:none!important}
.rmm-print table.rmm-table{border-collapse:collapse;margin:.35em 0}.rmm-print table.rmm-table th,.rmm-print table.rmm-table td{border:1px solid #d3d8de;padding:4px 10px;font-size:${o.fontSize}pt!important;text-align:left}.rmm-print table.rmm-table th{background:#f6f7f9;font-weight:600!important}
.rmm-print img{max-width:100%;break-inside:avoid}.rmm-print pre,.rmm-print table,.rmm-print .katex-display{break-inside:avoid}
.rmm-print pre{background:#f6f7f9!important;border-radius:4px;padding:8px 10px!important;white-space:pre-wrap!important;font-size:.88em!important}
.rmm-print a{color:#215db0;text-decoration:none}
.rmm-print .rm-page-ref--link{color:#215db0!important}.rmm-print .rm-page-ref__brackets{display:none}
.rmm-print span.rm-page-ref.rm-page-ref--tag{color:#738091!important}
.rmm-print .bp3-popover-wrapper,.rmm-print .bp3-popover-target{display:inline!important}
/* Block refs stay inline with the sentence (seen in Roam PDF: they broke onto their own underlined line). */
.rmm-print .rm-block-ref{display:inline!important;border:0!important;text-decoration:none!important;background:#f3f5f8;border-radius:3px;padding:0 3px;color:inherit!important}
.rmm-print .rm-block-ref *{display:inline!important;margin:0!important}
.rmm-print .rm-highlight{background:#fff3b0!important;color:inherit!important}
.rmm-print .rmm-refs{margin-top:2em;border-top:1px solid #d3d8de;padding-top:.8em}.rmm-print .rmm-refs h2{font-size:1.2em}
.rmm-print .rmm-ref-page{font-weight:600;margin:.8em 0 .2em}
.rmm-print .bp3-button,.rmm-print .rm-block__controls,.rmm-print .block-ref-count-button{display:none!important}
.rmm-print section+section{break-before:page}
.rmm-print .rmm-cover{break-after:page;padding-top:30vh}
.rmm-print .rmm-cover h1::before{content:'';display:block;width:56px;height:4px;border-radius:2px;background:#2d72d2;margin-bottom:22px}
.rmm-print .rmm-cover h1{font-size:${Math.round(o.fontSize * 2.6)}pt!important;font-weight:700!important;margin:0 0 .4em!important;letter-spacing:-.02em}
.rmm-print .rmm-cover p{color:#5f6b7c!important;margin:0!important}
.rmm-print .rmm-toc{break-after:page}.rmm-print .rmm-toc h2{font-size:${Math.round(o.fontSize * 1.4)}pt!important;font-weight:700!important;margin:0 0 .8em!important}
.rmm-print .rmm-toc ol{padding-left:1.4em!important}.rmm-print .rmm-toc li{margin:.35em 0!important;list-style:decimal!important}
`;

/** Paper width in CSS pixels for the on-screen preview. */
const paperPx = (o: PrintOptions) => { const mm = o.paper === 'A4' ? (o.landscape ? 297 : 210) : (o.landscape ? 279.4 : 215.9); return Math.round(mm * 96 / 25.4); };
const previewCss = (o: PrintOptions) => `@media screen{html{background:#e8ebef!important}body{padding:20px 0!important}.rmm-print{width:${paperPx(o)}px;margin:0 auto;background:#fff;padding:${Math.round(o.margin * 96 / 25.4)}px;box-sizing:border-box;box-shadow:0 1px 3px rgba(17,20,24,.12),0 8px 24px rgba(17,20,24,.08)}.rmm-print section+section,.rmm-print .rmm-toc{margin-top:${Math.round(o.margin * 96 / 25.4) * 2}px;padding-top:${Math.round(o.margin * 96 / 25.4)}px;border-top:2px dashed #d3d8de}.rmm-print .rmm-cover{padding-top:120px;min-height:400px}}`;

type Render = (el: HTMLElement, string: string) => void;

/** Task macros print as glyphs, inline attributes as labels; Markdown tables print as tables. */
function renderBlock(render: Render, el: HTMLElement, raw: string) {
  const table = tableIn(raw);
  if (!table) { render(el, printText(raw)); return; }
  if (table.before.trim()) { const d = document.createElement('div'); render(d, printText(table.before)); el.append(d); }
  const t = document.createElement('table'); t.className = 'rmm-table';
  table.cells.forEach((row, r) => { const tr = document.createElement('tr'); row.forEach((cell, c) => { const td = document.createElement(r ? 'td' : 'th'); td.style.textAlign = table.align[c] || 'left'; render(td, printText(cell)); tr.append(td); }); t.append(tr); });
  el.append(t);
  if (table.after.trim()) { const d = document.createElement('div'); render(d, printText(table.after)); el.append(d); }
}

async function renderSection(ctx: Ctx, render: Render, host: HTMLElement, uid: string, o: PrintOptions) {
  const pull = ctx.api.pull(PULL, [':block/uid', uid]);
  if (!pull) return;
  const root = toTree(pull);
  const isPage = !!pull[':node/title'];
  const title = pull[':node/title'] ?? root.string;
  const section = document.createElement('section'); section.id = `p-${uid}`;
  const h1 = document.createElement('h1'); h1.className = 'rmm-print-title'; h1.textContent = title; section.append(h1);
  const childrenOf = (n: Tree) => (!o.respectCollapsed || n.open ? n.children : []);
  // A hidden attribute line leaves its children, one level up.
  const printed = (nodes: Tree[]): Tree[] => nodes.flatMap(n => (o.hideAttributes && attributeOnly(n.string) ? printed(childrenOf(n)) : [n]));
  const list = (nodes: Tree[]) => {
    const ul = document.createElement('ul');
    for (const n of printed(nodes)) {
      const li = document.createElement('li');
      li.className = [n.heading ? `h${n.heading}` : '', tableIn(n.string) ? 'is-table' : ''].filter(Boolean).join(' ');
      const b = document.createElement('div'); b.className = 'rmm-b';
      renderBlock(render, b, n.string);
      li.append(b);
      const kids = childrenOf(n); if (printed(kids).length) li.append(list(kids));
      ul.append(li);
    }
    return ul;
  };
  section.append(list(isPage ? root.children : [{ ...root, children: root.children }]));
  if (o.linkedRefs) {
    const rows: [string, string, string][] = await ctx.api.data.async.q(`[:find ?u ?s ?t :where [?p :block/uid "${uid}"] [?b :block/refs ?p] [?b :block/uid ?u] [?b :block/string ?s] [?b :block/page ?pg] [?pg :node/title ?t]]`);
    if (rows.length) {
      const sec = document.createElement('div'); sec.className = 'rmm-refs';
      const h = document.createElement('h2'); h.textContent = ctx.t('被引用', 'Linked references'); sec.append(h);
      const byPage = new Map<string, [string, string][]>();
      for (const [u, s, t] of rows) byPage.set(t, [...(byPage.get(t) ?? []), [u, s]]);
      for (const [t, items] of byPage) {
        const p = document.createElement('div'); p.className = 'rmm-ref-page'; p.textContent = t; sec.append(p);
        const ul = document.createElement('ul');
        for (const [, s] of items) { const li = document.createElement('li'); const b = document.createElement('div'); renderBlock(render, b, s); li.append(b); ul.append(li); }
        sec.append(ul);
      }
      section.append(sec);
    }
  }
  host.append(section);
}

/** Waits until Roam's asynchronous rendering stops changing the DOM. */
function settled(el: HTMLElement, quietMs = 350, maxMs = 8000): Promise<void> {
  return new Promise(resolve => {
    let timer = window.setTimeout(done, quietMs); const hard = window.setTimeout(done, maxMs);
    const mo = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(done, quietMs); });
    mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    function done() { mo.disconnect(); clearTimeout(timer); clearTimeout(hard); resolve(); }
  });
}

const titleOf = (ctx: Ctx, uid: string) => { const p = ctx.api.pull('[:node/title :block/string]', [':block/uid', uid]); return p?.[':node/title'] ?? (p?.[':block/string'] ?? '').slice(0, 60); };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Full HTML document for printing: one page, or several bound together with a cover and contents. */
export async function buildPrintHtml(ctx: Ctx, uid: string | string[], o: PrintOptions, extra = ''): Promise<string> {
  const uids = Array.isArray(uid) ? uid : [uid];
  if (!uids.length || !ctx.api.pull('[:block/uid]', [':block/uid', uids[0]])) throw new Error(ctx.t('找不到这个页面或块。', 'Page or block not found.'));
  const title = titleOf(ctx, uids[0]);
  const host = document.createElement('div'); host.className = 'rmm-print';
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:760px;visibility:hidden';
  document.body.append(host);
  // Roam mounts a component for every rendered string; each build takes its own down again.
  const rendered: HTMLElement[] = [];
  const render: Render = (el, string) => { ctx.api.ui.components.renderString({ el, string }); rendered.push(el); };
  try {
    if (uids.length > 1 && o.cover) {
      host.insertAdjacentHTML('beforeend', `<div class="rmm-cover"><h1>${esc(title)}</h1><p>${esc(ctx.t(`${uids.length} 个页面`, `${uids.length} pages`))} · ${new Date().toLocaleDateString()}</p></div><div class="rmm-toc"><h2>${esc(ctx.t('目录', 'Contents'))}</h2><ol>${uids.map(u => `<li><a href="#p-${u}">${esc(titleOf(ctx, u))}</a></li>`).join('')}</ol></div>`);
    }
    for (const u of uids) await renderSection(ctx, render, host, u, o);
    await settled(host);
    const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map(n => n.outerHTML).join('\n');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><base href="${location.origin}/">${styles}<style>${printCss(o)}</style>${extra ? `<style>${extra}</style>` : ''}</head><body><div class="rmm-print">${host.innerHTML}</div></body></html>`;
  } finally {
    for (const el of rendered) { try { ctx.api.ui.components.unmountNode({ el }); } catch { /* already gone */ } }
    host.remove();
  }
}

export async function printToPdf(ctx: Ctx, uid: string | string[], o: PrintOptions) {
  const html = await buildPrintHtml(ctx, uid, o);
  const frame = document.createElement('iframe');
  // No scripts in the printed page. `allow-modals` is what lets the browser open its print dialog.
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.append(frame);
  const doc = frame.contentDocument!; doc.open(); doc.write(html); doc.close();
  await new Promise(r => setTimeout(r, 400));
  await Promise.all([...doc.images].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
  await (doc as any).fonts?.ready;
  const win = frame.contentWindow!;
  const cleanup = () => setTimeout(() => frame.remove(), 1000);
  win.addEventListener('afterprint', cleanup, { once: true });
  win.focus(); win.print();
  setTimeout(cleanup, 60_000);
}

/** Pages a binder can collect: pages linked from this one (in reading order) or its namespace. */
export function binderSources(ctx: Ctx, uid: string): { linked: string[]; namespace: string[] } {
  const title = ctx.api.pull('[:node/title]', [':block/uid', uid])?.[':node/title'];
  if (!title) return { linked: [], namespace: [] };
  const strings: string[] = [];
  const walk = (b: any) => (b[':block/children'] ?? []).sort((x: any, y: any) => (x[':block/order'] ?? 0) - (y[':block/order'] ?? 0)).forEach((c: any) => { strings.push(c[':block/string'] ?? ''); walk(c); });
  walk(ctx.api.pull('[:block/order :block/string {:block/children ...}]', [':block/uid', uid]) ?? {});
  const seen = new Set<string>(); const linked: string[] = [uid];
  const builtin = new Set(['TODO', 'DONE', 'query', 'embed', 'table', 'kanban', 'video', 'youtube', 'iframe', 'pdf', 'mentions', 'diagram', 'calc', 'slider', 'word-count', 'POMO', 'date', 'mindmap']);
  for (const s of strings) for (const m of s.matchAll(/\[\[([^\]]+)\]\]/g)) {
    // Macros like {{[[TODO]]}} are not links (seen in Roam: TODO and DONE showed up as chapters).
    if (s.slice(Math.max(0, m.index! - 2), m.index) === '{{') continue;
    const t = m[1]; if (builtin.has(t) || seen.has(t) || t === title || /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(st|nd|rd|th), \d{4}$/.test(t)) continue; seen.add(t);
    const u = ctx.api.pull('[:block/uid]', [':node/title', t])?.[':block/uid']; if (u && linked.length < 60) linked.push(u);
  }
  const ns: [string, string][] = ctx.api.q('[:find ?t ?u :in $ ?prefix :where [?p :node/title ?t] [(clojure.string/starts-with? ?t ?prefix)] [?p :block/uid ?u]]', `${title}/`);
  return { linked: linked.length > 1 ? linked : [], namespace: ns.length ? [uid, ...ns.sort((a, b) => a[0].localeCompare(b[0])).map(([, u]) => u)] : [] };
}

export function PrintDialog({ ctx, uid, title, onClose }: { ctx: Ctx; uid: string; title: string; onClose(): void }) {
  const t = ctx.t;
  const [o, setO] = useState<PrintOptions>({ ...defaultPrint, ...ctx.settings.get<Partial<PrintOptions>>('print', {}) });
  const [source, setSource] = useState<Source>('page');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const sources = useMemo(() => binderSources(ctx, uid), [uid]);
  const uids = source === 'linked' ? sources.linked : source === 'namespace' ? sources.namespace : [uid];
  const set = <K extends keyof PrintOptions>(k: K, v: PrintOptions[K]) => setO(prev => ({ ...prev, [k]: v }));
  const BPNumeric = NumericInput as unknown as React.ComponentType<any>;
  const BPSwitch = Switch as unknown as React.ComponentType<any>;
  const BPPopover = Popover as unknown as React.ComponentType<any>;
  const BPMenuItem = MenuItem as unknown as React.ComponentType<any>;
  const BPMenu = Menu as unknown as React.ComponentType<any>;

  // Live preview: rebuilt shortly after the options settle.
  useEffect(() => {
    let cancelled = false;
    setPreview(null); setPages(null);
    const timer = window.setTimeout(async () => {
      try { const html = await buildPrintHtml(ctx, uids, o, previewCss(o)); if (!cancelled) setPreview(html); } catch (e) { if (!cancelled) setPreview(`<p style="font:14px sans-serif;color:#c23030;padding:20px">${String(e instanceof Error ? e.message : e)}</p>`); }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [JSON.stringify(o), source]);
  const onPreviewLoad = () => {
    const doc = frame.current?.contentDocument; const sheet = doc?.querySelector<HTMLElement>('.rmm-print'); if (!doc || !sheet) return;
    const fitWidth = (frame.current!.clientWidth - 24) / sheet.offsetWidth;
    doc.documentElement.style.setProperty('zoom', String(Math.min(1, fitWidth)));
    const inner = sheet.scrollHeight - 2 * Math.round(o.margin * 96 / 25.4);
    setPages(pagesFor(inner, o.paper, o.margin) + (uids.length > 1 && o.cover ? 2 : 0));
  };

  const go = async () => {
    setBusy(true); void ctx.settings.set('print', o);
    try { await printToPdf(ctx, uids, o); onClose(); } catch (e) { ctx.toast(String(e instanceof Error ? e.message : e), 'danger'); setBusy(false); }
  };
  const docNodes = (u: string): DocNode[] => { const p = ctx.api.pull(PULL, [':block/uid', u]); if (!p) return []; const tr = toTree(p); const walk = (n: Tree): DocNode => ({ string: n.string, heading: n.heading, children: n.children.map(walk) }); return p[':node/title'] ? tr.children.map(walk) : [walk(tr)]; };
  const exportMarkdown = () => downloadText(`${title.slice(0, 60) || 'export'}.md`, uids.map(u => toMarkdownDoc(titleOf(ctx, u), docNodes(u))).join('\n---\n\n'), 'text/markdown');
  const exportHtml = async () => downloadText(`${title.slice(0, 60) || 'export'}.html`, await buildPrintHtml(ctx, uids, o, previewCss(o)), 'text/html');
  const seg = (on: boolean) => `rmm-seg${on ? ' is-on' : ''}`;

  return (
    <Dialog isOpen usePortal={false} onClose={onClose} icon="print" title={t(`导出：${title}`, `Export: ${title}`)} className="rmm-pdf" style={{ width: 'min(1000px, 96vw)' }}>
      <div className={`${Classes.DIALOG_BODY} rmm-pdf-body`}>
        <div className="rmm-pdf-options">
          {(sources.linked.length > 0 || sources.namespace.length > 0) && <div className="rmm-pdf-group">
            <div className="rmm-pdf-label">{t('内容来源', 'What to include')}</div>
            <div className="rmm-segs">
              <button type="button" className={seg(source === 'page')} onClick={() => setSource('page')}>{t('本页', 'This page')}</button>
              {sources.linked.length > 0 && <button type="button" className={seg(source === 'linked')} onClick={() => setSource('linked')}>{t(`连同链接的页面 · ${sources.linked.length}`, `With linked pages · ${sources.linked.length}`)}</button>}
              {sources.namespace.length > 0 && <button type="button" className={seg(source === 'namespace')} onClick={() => setSource('namespace')}>{t(`整个命名空间 · ${sources.namespace.length}`, `Whole namespace · ${sources.namespace.length}`)}</button>}
            </div>
          </div>}
          <div className="rmm-pdf-group">
            <div className="rmm-pdf-label">{t('版式', 'Layout')}</div>
            <div className="rmm-pdf-grid">
              <label>{t('纸张', 'Paper')}<HTMLSelect fill value={o.paper} onChange={e => set('paper', e.currentTarget.value as PrintOptions['paper'])} options={['A4', 'Letter']} /></label>
              <label>{t('方向', 'Orientation')}<div className="rmm-segs"><button type="button" className={seg(!o.landscape)} onClick={() => set('landscape', false)}>{t('纵向', 'Portrait')}</button><button type="button" className={seg(o.landscape)} onClick={() => set('landscape', true)}>{t('横向', 'Landscape')}</button></div></label>
              <label>{t('页边距 · 毫米', 'Margin · mm')}<BPNumeric fill min={5} max={40} value={o.margin} onValueChange={(v: number) => set('margin', v || 18)} /></label>
              <label>{t('字号 · pt', 'Font size · pt')}<BPNumeric fill min={8} max={18} value={o.fontSize} onValueChange={(v: number) => set('fontSize', v || 12)} /></label>
            </div>
          </div>
          <div className="rmm-pdf-group">
            <div className="rmm-pdf-label">{t('内容', 'Content')}</div>
            <BPSwitch checked={o.bullets} label={t('保留圆点', 'Keep bullets')} onChange={(e: any) => set('bullets', e.target.checked)} />
            <BPSwitch checked={o.pageNumbers} label={t('页码', 'Page numbers')} onChange={(e: any) => set('pageNumbers', e.target.checked)} />
            <BPSwitch checked={o.linkedRefs} label={t('附上被引用的块', 'Include linked references')} onChange={(e: any) => set('linkedRefs', e.target.checked)} />
            <BPSwitch checked={o.respectCollapsed} label={t('折叠的块不展开', 'Keep collapsed blocks collapsed')} onChange={(e: any) => set('respectCollapsed', e.target.checked)} />
            <BPSwitch checked={o.hideAttributes} label={t('隐藏属性行', 'Hide attribute lines')} onChange={(e: any) => set('hideAttributes', e.target.checked)} />
            {uids.length > 1 && <BPSwitch checked={o.cover} label={t('封面和目录', 'Cover and contents')} onChange={(e: any) => set('cover', e.target.checked)} />}
          </div>
        </div>
        <div className="rmm-pdf-preview">
          {preview ? <iframe ref={frame} sandbox="allow-same-origin" title={t('打印预览', 'Print preview')} srcDoc={preview} onLoad={onPreviewLoad} /> : <div className="rmm-pdf-loading"><Icon icon="document" iconSize={28} /><span>{t('正在排版预览…', 'Typesetting the preview…')}</span></div>}
          {pages !== null && <span className="rmm-pdf-pages">{t(`约 ${pages} 页`, `About ${pages} ${pages === 1 ? 'page' : 'pages'}`)}</span>}
        </div>
      </div>
      <div className={`${Classes.DIALOG_FOOTER} rmm-pdf-footer`}>
        <span className="rmm-pdf-note"><Icon icon="lock" iconSize={12} />{t('全程本地完成 · 文字可搜索可复制 · 链接可点击', 'Made on this computer · searchable text · working links')}</span>
        <div className={Classes.DIALOG_FOOTER_ACTIONS}>
          <BPPopover position={Position.TOP_RIGHT} content={<BPMenu>
            <BPMenuItem icon="document" text="Markdown (.md)" onClick={exportMarkdown} />
            <BPMenuItem icon="code" text="HTML (.html)" onClick={() => void exportHtml()} />
          </BPMenu>}><Button minimal rightIcon="caret-up">{t('其他格式', 'Other formats')}</Button></BPPopover>
          <Button onClick={onClose}>{t('取消', 'Cancel')}</Button>
          <Button intent="primary" icon="print" loading={busy} onClick={go}>{t('打印 / 另存为 PDF', 'Print / Save as PDF')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
