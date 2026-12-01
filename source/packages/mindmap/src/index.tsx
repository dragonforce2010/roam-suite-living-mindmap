import React from 'react';
import { defineExtension } from '../../core/src/v2/runtime.tsx';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { MindMap } from './MindMap.tsx';
import { buildPrintHtml, defaultPrint, PrintDialog } from './print.tsx';

const css = `
.rmm{position:relative;font-size:14px;font-weight:400;line-height:1.45;letter-spacing:normal;text-transform:none}
/* Absolute nodes in a zero-width stage would shrink to one character per line (seen in Roam). */
.rmm.rmm-inline{margin:6px 0;border:1px solid rgba(16,22,26,.15);border-radius:8px;overflow:hidden;background:rgba(255,255,255,.6)}
.bp3-dark .rmm.rmm-inline{border-color:rgba(255,255,255,.15);background:rgba(16,22,26,.25)}
.rmm-full{height:calc(100vh - 60px);display:flex;flex-direction:column}
.rmm-head{display:flex;align-items:center;gap:12px;padding:10px 16px 4px;flex-wrap:wrap}.rmm-head h2{margin:0;font-size:18px}.rmm-head .bp3-text-muted{font-size:12px}
.rmm-full .rmm-toolbar{top:52px}
.rmm-toolbar{position:absolute;top:6px;right:6px;z-index:3;background:inherit;border-radius:6px}
.rmm-canvas{position:relative;overflow:hidden;outline:none;cursor:grab;touch-action:none}
.rmm-full .rmm-canvas{flex:1}
.rmm-canvas:focus-visible{box-shadow:inset 0 0 0 2px #2b95d6}
.rmm-stage{position:absolute;left:0;top:0;transform-origin:0 0;transition:opacity .12s}
.rmm-links{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.rmm-links path{fill:none;stroke:#a7b6c2;stroke-width:1.5}
.bp3-dark .rmm-links path{stroke:#5c7080}
.rmm-node{position:absolute;width:max-content;padding:5px 10px;border-radius:8px;border:1px solid #ced9e0;background:#fff;color:#182026;cursor:pointer;user-select:none;max-width:280px}
.bp3-dark .rmm-node{background:#30404d;border-color:#5c7080;color:#f5f8fa}
.rmm-root{font-weight:700;border-width:2px;border-color:#5c7080;font-size:15px}
.rmm-selected{box-shadow:0 0 0 2px #2b95d6}
.rmm-drop{box-shadow:0 0 0 3px #0f9960;background:rgba(15,153,96,.12)!important}
.rmm-dragging{opacity:.45}
.rmm-label{display:inline-block;width:max-content;max-width:258px;overflow-wrap:anywhere;line-height:1.45}
.rmm-label .rm-page-ref,.rmm-label a{pointer-events:auto}
.rmm-edit{min-width:180px;max-width:258px;resize:none;font:inherit;padding:2px 4px}
.rmm-fold{position:absolute;top:50%;transform:translateY(-50%);min-width:18px;height:18px;border-radius:9px;border:1px solid #a7b6c2;background:#fff;color:#394b59;font-size:10px;line-height:15px;padding:0 4px;cursor:pointer}
.bp3-dark .rmm-fold{background:#293742;color:#f5f8fa;border-color:#5c7080}
.rmm-fold-r{right:-10px}.rmm-fold-l{left:-10px}
.rmm-ghost{position:fixed;z-index:30;pointer-events:none;padding:4px 8px;border-radius:6px;background:#182026;color:#fff;font-size:12px;opacity:.85}
.rmm-empty{padding:12px;opacity:.7}
.rmm-print-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
`;

const pageTitle = (ctx: Ctx, uid: string) => ctx.api.pull('[:node/title :block/string]', [':block/uid', uid]);

export default defineExtension({
  id: 'roam-living-mindmap', prefix: 'rmm', title: ['Roam Suite：活的脑图与 PDF', 'Roam Suite: Living Mindmap & PDF'], css,
  setup(ctx) {
    const openMap = ctx.mainView('map', ({ ctx: c, args }) => <MindMap ctx={c} rootUid={String(args[0])} full />);
    ctx.inline('mindmap', ({ blockUid, ctx: c }) => <MindMap ctx={c} rootUid={blockUid} onOpenFull={() => openMap(blockUid)} />);
    ctx.slash('脑图', 'Mind map', () => '{{mindmap}}');
    ctx.blockMenu('作为脑图打开', 'Open as mind map', uid => openMap(uid));
    ctx.pageMenu('作为脑图打开', 'Open as mind map', uid => openMap(uid));
    ctx.palette('把当前页面作为脑图打开', 'Open this page as mind map', async () => {
      const uid = await ctx.api.ui.mainWindow.getOpenPageOrBlockUid();
      if (uid) openMap(uid); else ctx.toast(ctx.t('请先打开一个页面。', 'Open a page first.'), 'warning');
    });

    const print = (uid: string) => {
      const host = document.createElement('div'); host.className = `rmm-root${ctx.dark() ? ' bp3-dark' : ''}`; document.body.append(host);
      const p = pageTitle(ctx, uid);
      const close = () => { off(); host.remove(); };
      const off = ctx.mount(host, <PrintDialog ctx={ctx} uid={uid} title={p?.[':node/title'] ?? (p?.[':block/string'] ?? '').slice(0, 40)} onClose={close} />);
    };
    ctx.pageMenu('导出 PDF…', 'Export PDF…', uid => print(uid));
    // Public API for scripting and E2E (removed on unload).
    (window as any).roamSuiteMindmap = { buildPrintHtml: (uid: string, options = {}) => buildPrintHtml(ctx, uid, { ...defaultPrint, ...options }), openMap, print };
    ctx.dispose(() => { delete (window as any).roamSuiteMindmap; });
    ctx.blockMenu('导出 PDF…', 'Export PDF…', uid => print(uid));
    ctx.palette('把当前页面导出为 PDF', 'Export this page as PDF', async () => {
      const uid = await ctx.api.ui.mainWindow.getOpenPageOrBlockUid();
      if (uid) print(uid); else ctx.toast(ctx.t('请先打开一个页面。', 'Open a page first.'), 'warning');
    });
  },
});
