// Vector PDF through the browser's print engine: Roam renders each block (math, refs, images),
// the result is typeset in an iframe with Roam's own stylesheets and printed. Text stays text.
import React, { useState } from 'react';
import { Button, Classes, HTMLSelect, NumericInput, Switch } from '@blueprintjs/core';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { Dialog } from '../../core/src/v2/ui.tsx';
import { parseMarkdownTable } from '../../knowledge/src/table.ts';
import { printable } from './model.ts';

export interface PrintOptions { paper: 'A4' | 'Letter'; landscape: boolean; margin: number; fontSize: number; bullets: boolean; pageNumbers: boolean; linkedRefs: boolean; respectCollapsed: boolean; hideAttributes: boolean }
export const defaultPrint: PrintOptions = { paper: 'A4', landscape: false, margin: 18, fontSize: 12, bullets: true, pageNumbers: true, linkedRefs: false, respectCollapsed: false, hideAttributes: false };

interface Tree { uid: string; string: string; open: boolean; heading?: number; children: Tree[] }
const PULL = '[:block/uid :block/string :node/title :block/open :block/heading :block/order {:block/children ...}]';
const toTree = (b: any): Tree => ({ uid: b[':block/uid'], string: b[':block/string'] ?? '', open: b[':block/open'] !== false, heading: b[':block/heading'], children: [...(b[':block/children'] ?? [])].sort((x: any, y: any) => (x[':block/order'] ?? 0) - (y[':block/order'] ?? 0)).map(toTree) });
const attributeOnly = (s: string) => /^[^:\n`]+::/.test(s.trim()) && !s.includes('\n');

export const printCss = (o: PrintOptions) => `
@page{size:${o.paper}${o.landscape ? ' landscape' : ''};margin:${o.margin}mm${o.pageNumbers ? ';@bottom-center{content:counter(page) " / " counter(pages);font:10px sans-serif;color:#5c7080}' : ''}}
html,body{height:auto!important;overflow:visible!important;background:#fff!important;color:#182026!important}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif}
/* Roam's stylesheets are included for math and references; pin everything typographic (seen in Roam: headings inflated their children). */
.rmm-print,.rmm-print ul,.rmm-print li,.rmm-print .rmm-b{font-size:${o.fontSize}pt!important;line-height:1.55!important;font-weight:400!important;color:#182026!important}
.rmm-print h1.rmm-print-title{font-size:${Math.round(o.fontSize * 2)}pt!important;font-weight:700!important;line-height:1.25!important;margin:0 0 .6em!important}
.rmm-print ul{margin:0!important;padding-left:1.4em!important;list-style:${o.bullets ? 'disc' : 'none'} outside!important}
.rmm-print ul ul{list-style-type:${o.bullets ? 'circle' : 'none'}!important}
.rmm-print>ul{padding-left:${o.bullets ? '1.2em' : '0'}!important}
.rmm-print li{margin:.15em 0!important;display:list-item!important}
.rmm-print li::marker{font-size:${o.fontSize}pt}
.rmm-print .rmm-b{break-inside:avoid}
.rmm-print li.h1>.rmm-b{font-size:${Math.round(o.fontSize * 1.6)}pt!important;font-weight:700!important;margin-top:.5em}
.rmm-print li.h2>.rmm-b{font-size:${Math.round(o.fontSize * 1.35)}pt!important;font-weight:700!important;margin-top:.4em}
.rmm-print li.h3>.rmm-b{font-size:${Math.round(o.fontSize * 1.15)}pt!important;font-weight:700!important}
.rmm-print .rmm-b strong,.rmm-print .rmm-b b{font-weight:700!important}
.rmm-print li.h1>.rmm-b,.rmm-print li.h2>.rmm-b,.rmm-print li.h3>.rmm-b{break-after:avoid}
.rmm-print table.rmm-table{border-collapse:collapse;margin:.3em 0}.rmm-print table.rmm-table th,.rmm-print table.rmm-table td{border:1px solid #ced9e0;padding:3px 8px;font-size:${o.fontSize}pt!important}.rmm-print table.rmm-table th{background:#f5f8fa;font-weight:600!important}
.rmm-print img{max-width:100%;break-inside:avoid}.rmm-print pre,.rmm-print table,.rmm-print .katex-display{break-inside:avoid}
.rmm-print a{color:#106ba3;text-decoration:none}
.rmm-print .rm-page-ref--link{color:#106ba3}.rmm-print .rm-page-ref__brackets{display:none}
.rmm-print .rmm-refs{margin-top:2em;border-top:1px solid #ced9e0;padding-top:.8em}.rmm-print .rmm-refs h2{font-size:1.2em}
.rmm-print .rmm-ref-page{font-weight:600;margin:.8em 0 .2em}
.rmm-print .bp3-button,.rmm-print .rm-block__controls,.rmm-print .block-ref-count-button{display:none!important}
`;

/** Task macros print as glyphs (checkbox inputs print blank); Markdown tables print as tables. */
function renderBlock(ctx: Ctx, el: HTMLElement, raw: string) {
  const table = parseMarkdownTable(raw);
  if (!table) { ctx.api.ui.components.renderString({ el, string: printable(raw) }); return; }
  if (table.before.trim()) { const d = document.createElement('div'); ctx.api.ui.components.renderString({ el: d, string: printable(table.before) }); el.append(d); }
  const t = document.createElement('table'); t.className = 'rmm-table';
  table.cells.forEach((row, r) => { const tr = document.createElement('tr'); row.forEach((cell, c) => { const td = document.createElement(r ? 'td' : 'th'); td.style.textAlign = table.align[c] || 'left'; ctx.api.ui.components.renderString({ el: td, string: printable(cell) }); tr.append(td); }); t.append(tr); });
  el.append(t);
  if (table.after.trim()) { const d = document.createElement('div'); ctx.api.ui.components.renderString({ el: d, string: printable(table.after) }); el.append(d); }
}

async function renderInto(ctx: Ctx, host: HTMLElement, root: Tree, title: string, o: PrintOptions) {
  const h1 = document.createElement('h1'); h1.className = 'rmm-print-title'; h1.textContent = title; host.append(h1);
  const list = (nodes: Tree[]) => {
    const ul = document.createElement('ul');
    for (const n of nodes) {
      if (o.hideAttributes && attributeOnly(n.string)) continue;
      const li = document.createElement('li'); if (n.heading) li.className = `h${n.heading}`;
      const b = document.createElement('div'); b.className = 'rmm-b';
      renderBlock(ctx, b, n.string);
      li.append(b);
      if (n.children.length && (!o.respectCollapsed || n.open)) li.append(list(n.children));
      ul.append(li);
    }
    return ul;
  };
  host.append(list(root.children));
  if (o.linkedRefs) {
    const rows: [string, string, string][] = await ctx.api.data.async.q(`[:find ?u ?s ?t :where [?p :block/uid "${root.uid}"] [?b :block/refs ?p] [?b :block/uid ?u] [?b :block/string ?s] [?b :block/page ?pg] [?pg :node/title ?t]]`);
    if (rows.length) {
      const sec = document.createElement('section'); sec.className = 'rmm-refs';
      const h = document.createElement('h2'); h.textContent = ctx.t('被引用', 'Linked references'); sec.append(h);
      const byPage = new Map<string, [string, string][]>();
      for (const [u, s, t] of rows) byPage.set(t, [...(byPage.get(t) ?? []), [u, s]]);
      for (const [t, items] of byPage) {
        const p = document.createElement('div'); p.className = 'rmm-ref-page'; p.textContent = t; sec.append(p);
        const ul = document.createElement('ul');
        for (const [, s] of items) { const li = document.createElement('li'); const b = document.createElement('div'); renderBlock(ctx, b, s); li.append(b); ul.append(li); }
        sec.append(ul);
      }
      host.append(sec);
    }
  }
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

/** Full HTML document for printing (also used by tests to check the output is text). */
export async function buildPrintHtml(ctx: Ctx, uid: string, o: PrintOptions): Promise<string> {
  const pull = ctx.api.pull(PULL, [':block/uid', uid]);
  if (!pull) throw new Error(ctx.t('找不到这个页面或块。', 'Page or block not found.'));
  const root = toTree(pull);
  const title = pull[':node/title'] ?? root.string;
  const host = document.createElement('div'); host.className = 'rmm-print';
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:760px;visibility:hidden';
  document.body.append(host);
  try {
    await renderInto(ctx, host, pull[':node/title'] ? root : { ...root, children: [{ ...root, children: root.children }] }, title, o);
    await settled(host);
    const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map(n => n.outerHTML).join('\n');
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><base href="${location.origin}/">${styles}<style>${printCss(o)}</style></head><body><div class="rmm-print">${host.innerHTML}</div></body></html>`;
  } finally { host.remove(); }
}

export async function printToPdf(ctx: Ctx, uid: string, o: PrintOptions) {
  const html = await buildPrintHtml(ctx, uid, o);
  const frame = document.createElement('iframe');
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

export function PrintDialog({ ctx, uid, title, onClose }: { ctx: Ctx; uid: string; title: string; onClose(): void }) {
  const t = ctx.t;
  const [o, setO] = useState<PrintOptions>({ ...defaultPrint, ...ctx.settings.get<Partial<PrintOptions>>('print', {}) });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PrintOptions>(k: K, v: PrintOptions[K]) => setO(prev => ({ ...prev, [k]: v }));
  const BPNumeric = NumericInput as unknown as React.ComponentType<any>;
  const go = async () => {
    setBusy(true); void ctx.settings.set('print', o);
    try { await printToPdf(ctx, uid, o); onClose(); } catch (e) { ctx.toast(String(e instanceof Error ? e.message : e), 'danger'); setBusy(false); }
  };
  return (
    <Dialog isOpen usePortal={false} onClose={onClose} icon="print" title={t(`导出 PDF：${title}`, `Export PDF: ${title}`)} style={{ width: 'min(520px, 94vw)' }}>
      <div className={Classes.DIALOG_BODY}>
        <div className="rmm-print-grid">
          <label className={Classes.LABEL}>{t('纸张', 'Paper')}<HTMLSelect fill value={o.paper} onChange={e => set('paper', e.currentTarget.value as PrintOptions['paper'])} options={['A4', 'Letter']} /></label>
          <label className={Classes.LABEL}>{t('页边距（毫米）', 'Margin (mm)')}<BPNumeric fill min={5} max={40} value={o.margin} onValueChange={(v: number) => set('margin', v || 18)} /></label>
          <label className={Classes.LABEL}>{t('字号（pt）', 'Font size (pt)')}<BPNumeric fill min={8} max={18} value={o.fontSize} onValueChange={(v: number) => set('fontSize', v || 12)} /></label>
        </div>
        <Switch checked={o.landscape} label={t('横向', 'Landscape')} onChange={e => set('landscape', (e.target as HTMLInputElement).checked)} />
        <Switch checked={o.bullets} label={t('保留圆点', 'Keep bullets')} onChange={e => set('bullets', (e.target as HTMLInputElement).checked)} />
        <Switch checked={o.pageNumbers} label={t('页码', 'Page numbers')} onChange={e => set('pageNumbers', (e.target as HTMLInputElement).checked)} />
        <Switch checked={o.linkedRefs} label={t('附上被引用的块', 'Include linked references')} onChange={e => set('linkedRefs', (e.target as HTMLInputElement).checked)} />
        <Switch checked={o.respectCollapsed} label={t('折叠的块不展开', 'Leave collapsed blocks collapsed')} onChange={e => set('respectCollapsed', (e.target as HTMLInputElement).checked)} />
        <Switch checked={o.hideAttributes} label={t('隐藏属性行（如 scheduled::）', 'Hide attribute lines (e.g. scheduled::)')} onChange={e => set('hideAttributes', (e.target as HTMLInputElement).checked)} />
        <p className={Classes.TEXT_MUTED}>{t('会打开系统打印窗口，选择“另存为 PDF”。文字可搜索、可复制，链接可点击；全程本地完成，不上传任何内容。', 'Opens the print dialog; choose “Save as PDF”. Text stays searchable and selectable, links stay clickable. Everything happens locally.')}</p>
      </div>
      <div className={Classes.DIALOG_FOOTER}><div className={Classes.DIALOG_FOOTER_ACTIONS}>
        <Button onClick={onClose}>{t('取消', 'Cancel')}</Button>
        <Button intent="primary" icon="print" loading={busy} onClick={go}>{t('打印 / 另存为 PDF', 'Print / Save as PDF')}</Button>
      </div></div>
    </Dialog>
  );
}
