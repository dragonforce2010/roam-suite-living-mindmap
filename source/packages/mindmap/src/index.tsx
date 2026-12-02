import React from 'react';
import { defineExtension } from '../../core/src/v2/runtime.tsx';
import type { Ctx } from '../../core/src/v2/runtime.tsx';
import { MindMap } from './MindMap.tsx';
import { binderSources, buildPrintHtml, defaultPrint, PrintDialog } from './print.tsx';

const css = `
.rmm{position:relative;font-size:14px;font-weight:400;line-height:1.45;letter-spacing:normal;text-transform:none;color:var(--rs-fg)}
/* Absolute nodes in a zero-width stage would shrink to one character per line (seen in Roam). */
.rmm.rmm-inline{margin:8px 0;border:1px solid var(--rs-border);border-radius:14px;overflow:hidden;background:linear-gradient(180deg,var(--rs-surface),var(--rs-surface-2));box-shadow:var(--rs-shadow)}
.rmm-full{height:calc(100vh - 60px);display:flex;flex-direction:column;background:var(--rs-surface)}
.rmm-head{display:flex;align-items:center;gap:14px;padding:12px 18px 8px;flex-wrap:wrap;border-bottom:1px solid var(--rs-border)}
.rmm-head h2{margin:0;font-size:18px;font-weight:700;color:var(--rs-fg);display:flex;align-items:center;gap:8px}
.rmm-head-tag{font-size:11px;font-weight:600;color:var(--rs-accent);background:var(--rs-accent-soft);border-radius:9px;padding:1px 8px}
.rmm-head-hint{margin-left:auto;display:flex;align-items:center;gap:5px;font-size:12px;color:var(--rs-muted)}
.rmm-bar{position:absolute;top:8px;left:10px;right:8px;z-index:4;display:flex;align-items:flex-start;gap:8px;pointer-events:none}
.rmm-full .rmm-bar{top:62px}
.rmm-bar>*{pointer-events:auto}
.rmm-tools,.rmm-pinned{display:flex;align-items:center;gap:1px;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--rs-surface) 92%,transparent);border:1px solid var(--rs-border);box-shadow:var(--rs-shadow);backdrop-filter:blur(6px)}
.rmm-tools{margin-left:auto;opacity:0;transform:translateY(-3px);transition:opacity var(--rs-fast),transform var(--rs-fast)}
.rmm:hover .rmm-tools,.rmm:focus-within .rmm-tools{opacity:1;transform:none}
.rmm-sep{width:1px;height:16px;background:var(--rs-border-strong);margin:0 3px}
.rmm-tools .bp3-button .bp3-icon,.rmm-pinned .bp3-button .bp3-icon{color:var(--rs-muted)!important}
.rmm-pinned .bp3-button{color:var(--rs-fg)!important}
.rmm-crumbs,.rmm-find{display:flex;align-items:center;gap:4px;height:30px;padding:0 6px 0 10px;border-radius:9px;background:var(--rs-surface);border:1px solid var(--rs-border);box-shadow:var(--rs-shadow);font-size:12px;color:var(--rs-muted)}
.rmm-crumbs button{border:0;background:none;color:var(--rs-fg)!important;font:inherit;cursor:pointer;padding:2px 4px;border-radius:4px}.rmm-crumbs button:hover{background:var(--rs-hover)}
.rmm-crumbs button:last-of-type:not(.rmm-crumb-x){font-weight:600}
.rmm-find input{border:0;outline:0;background:none;color:var(--rs-fg);font:inherit;width:160px}
.rmm-find-n{min-width:34px;text-align:right;font-variant-numeric:tabular-nums}
.rmm-canvas{position:relative;overflow:hidden;outline:none;cursor:grab;touch-action:none}
.rmm-canvas:active{cursor:grabbing}
.rmm-full .rmm-canvas{flex:1;background:radial-gradient(circle at 1px 1px,var(--rs-border) 1px,transparent 0) 0 0/22px 22px}
.rmm-canvas:focus-visible{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--rs-accent) 45%,transparent)}
.rmm-stage{position:absolute;left:0;top:0;transform-origin:0 0;transition:opacity .12s;will-change:transform}
.rmm-links{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.rmm-links path{fill:none;stroke:var(--rs-border-strong);stroke-width:1.6;stroke-linecap:round;transition:d .2s var(--rs-ease)}
.rmm-colors .rmm-links path{stroke-opacity:.55}.rmm-links path.is-trunk{stroke-width:2.6}
.rmm-node{position:absolute;width:max-content;padding:6px 12px;border-radius:10px;border:1px solid var(--rs-border-strong);background:var(--rs-surface);color:var(--rs-fg);cursor:pointer;user-select:none;max-width:300px;box-shadow:0 1px 2px rgba(17,20,24,.05);transition:box-shadow var(--rs-fast),border-color var(--rs-fast),background var(--rs-fast),opacity var(--rs-fast)}
.rmm-node:hover{border-color:var(--rs-accent)}
.rmm-node.rmm-is-root{font-size:16px;font-weight:700;padding:9px 16px;border:2px solid var(--rs-accent);border-radius:12px;box-shadow:0 2px 10px color-mix(in srgb,var(--rs-accent) 20%,transparent)}
.rmm-d1{font-weight:600;font-size:14.5px}
.rmm-colors .rmm-d1{border-color:var(--b,var(--rs-border-strong));background:color-mix(in srgb,var(--b,transparent) 11%,var(--rs-surface))}
.rmm-colors .rmm-d2,.rmm-colors .rmm-d3{border-color:color-mix(in srgb,var(--b,var(--rs-border-strong)) 40%,var(--rs-border-strong))}
.rmm-d3{font-size:13px}
.rmm-selected{outline:2px solid var(--rs-accent);outline-offset:2px}
.rmm-drop{box-shadow:0 0 0 3px var(--rs-success)!important;background:var(--rs-success-soft)!important}
.rmm-dragging{opacity:.4}
.rmm-cut{opacity:.45;border-style:dashed}
.rmm-match{background:color-mix(in srgb,#f5c542 24%,var(--rs-surface))!important}
.rmm-match-current{box-shadow:0 0 0 3px #f5c542!important}
.rmm-virtual{background:var(--rs-surface-2);border-style:dashed}
.rmm-label{display:inline-block;width:max-content;max-width:276px;overflow-wrap:anywhere;line-height:1.45}
.rmm-label .rm-page-ref,.rmm-label a{pointer-events:auto}
.rmm-label img{display:block;max-width:220px;max-height:150px;border-radius:6px;margin:2px 0}
.rmm-table{border-collapse:collapse;font-size:12px;margin:2px 0}.rmm-table th,.rmm-table td{border:1px solid var(--rs-border-strong);padding:2px 7px;text-align:left}.rmm-table th{background:var(--rs-surface-2);font-weight:600}
.rmm-edit{min-width:180px;max-width:276px;resize:none;font:inherit;padding:2px 4px}
.rmm-fold{position:absolute;min-width:18px;height:18px;border-radius:9px;border:1px solid var(--b,var(--rs-border-strong));background:var(--rs-surface);color:var(--rs-muted)!important;font-size:10px;font-weight:600;line-height:15px;padding:0 4px;cursor:pointer;opacity:.85}
.rmm-fold:hover{opacity:1;color:var(--rs-fg)!important}
.rmm-fold-r{top:50%;right:-10px;transform:translateY(-50%)}.rmm-fold-l{top:50%;left:-10px;transform:translateY(-50%)}.rmm-fold-b{left:50%;bottom:-10px;transform:translateX(-50%)}.rmm-fold-bl{left:0;bottom:-10px}
.rmm-ghost{position:fixed;z-index:30;pointer-events:none;padding:4px 10px;border-radius:12px;background:var(--rs-accent);color:#fff;font-size:12px;font-weight:600;box-shadow:var(--rs-shadow-pop)}
.rmm-empty{padding:16px;color:var(--rs-muted)}
.rmm-split{flex:1;display:grid;grid-template-columns:minmax(280px,38%) 1fr;min-height:0}
.rmm-split .rmm-canvas{height:100%}
.rmm-outline{overflow:auto;padding:14px 18px;border-right:1px solid var(--rs-border);background:var(--rs-surface)}
.rmm-outline .rmm-inline{display:none}
.rmm-pdf .bp3-dialog-body{margin:16px 20px}
.rmm-pdf-body{display:grid;grid-template-columns:280px 1fr;gap:22px;height:min(64vh,640px)}
.rmm-pdf-options{display:flex;flex-direction:column;gap:20px;overflow:auto;padding-right:2px}
.rmm-pdf-label{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--rs-muted);margin-bottom:10px}
.rmm-pdf-group .bp3-control{font-weight:400!important;margin-bottom:9px;color:var(--rs-fg)}
.rmm-pdf-grid{display:grid;grid-template-columns:1fr 1.3fr;gap:12px}
.rmm-pdf-grid .rmm-segs{display:flex}.rmm-pdf-grid .rmm-seg{flex:1;text-align:center;padding:6px 4px}
.rmm-pdf-grid label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:400;color:var(--rs-muted)}
.rmm-segs{display:inline-flex;border:1px solid var(--rs-border-strong);border-radius:7px;overflow:hidden}
.rmm-segs.is-col{display:flex;flex-direction:column;width:100%}
.rmm-seg{border:0;background:transparent;color:var(--rs-fg)!important;font:inherit;font-size:12.5px;font-weight:400;padding:6px 10px;cursor:pointer;text-align:left;transition:background var(--rs-fast)}
.rmm-seg:hover{background:var(--rs-hover)}
.rmm-segs:not(.is-col) .rmm-seg+.rmm-seg{border-left:1px solid var(--rs-border-strong)}
.rmm-segs.is-col .rmm-seg+.rmm-seg{border-top:1px solid var(--rs-border-strong)}
.rmm-seg.is-on{background:var(--rs-accent)!important;color:#fff!important;font-weight:600}
.rmm-pdf-preview{position:relative;border-radius:12px;background:#e8ebef;overflow:hidden;border:1px solid var(--rs-border)}
.rmm-pdf-preview iframe{width:100%;height:100%;border:0;display:block}
.rmm-pdf-loading{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#5f6b7c;font-size:13px}
.rmm-pdf-pages{position:absolute;right:12px;bottom:12px;background:rgba(28,33,39,.78);color:#fff;font-size:11px;font-weight:600;border-radius:10px;padding:3px 9px}
.rmm-pdf-footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
.rmm-pdf-note{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--rs-muted)}
@media (max-width:760px){.rmm-pdf-body{grid-template-columns:1fr;height:auto}.rmm-pdf-preview{height:50vh}}
`;

const pageTitle = (ctx: Ctx, uid: string) => ctx.api.pull('[:node/title :block/string]', [':block/uid', uid]);

export default defineExtension({
  id: 'roam-living-mindmap', prefix: 'rmm', title: ['Roam Suite：活的脑图与 PDF', 'Roam Suite: Living Mindmap & PDF'], css,
  setup(ctx) {
    const openMap = ctx.mainView('map', ({ ctx: c, args }) => <MindMap ctx={c} rootUid={String(args[0])} full source={args[1] === 'refs' ? 'refs' : 'block'} />);
    const shortcuts = ctx.shortcuts([
      { keys: '↑ ↓ ← →', zh: '在节点间移动', en: 'Move between nodes' },
      { keys: 'Enter', zh: '新增同级节点', en: 'Add a sibling' },
      { keys: 'Tab', zh: '新增子节点', en: 'Add a child' },
      { keys: '⇧ Tab', zh: '提升一级', en: 'Move up a level' },
      { keys: 'F2', zh: '编辑（双击也可以）', en: 'Edit (or double-click)' },
      { keys: 'Space', zh: '折叠 / 展开（与大纲同步）', en: 'Fold / unfold (synced with the outline)' },
      { keys: '⌥ ↑', zh: '与上一个同级交换', en: 'Swap with the previous sibling' },
      { keys: '⌥ ↓', zh: '与下一个同级交换', en: 'Swap with the next sibling' },
      { keys: '⇧ Click', zh: '多选；拖动可一起移动', en: 'Multi-select; drag to move together' },
      { keys: '⌘ X', zh: '剪切所选节点', en: 'Cut the selected nodes' },
      { keys: '⌘ V', zh: '粘贴到所选节点下', en: 'Paste under the selected node' },
      { keys: 'F', zh: '聚焦所选分支（再按退出）', en: 'Focus the selected branch (again to leave)' },
      { keys: '/', zh: '在图中查找', en: 'Find in the map' },
      { keys: 'Delete', zh: '删除（带子节点时先预览）', en: 'Delete (previewed when it has children)' },
      { keys: '⌘ Z', zh: '撤销', en: 'Undo' },
    ]);
    ctx.inline('mindmap', ({ blockUid, ctx: c }) => <MindMap ctx={c} rootUid={blockUid} onOpenFull={() => openMap(blockUid)} />);
    ctx.slash('脑图', 'Mind map', () => '{{mindmap}}');
    ctx.blockMenu('作为脑图打开', 'Open as mind map', uid => openMap(uid));
    ctx.pageMenu('作为脑图打开', 'Open as mind map', uid => openMap(uid));
    ctx.pageMenu('把被引用画成脑图', 'Linked references as a mind map', uid => openMap(uid, 'refs'));
    ctx.palette('把当前页面作为脑图打开', 'Open this page as mind map', async () => {
      const uid = await ctx.api.ui.mainWindow.getOpenPageOrBlockUid();
      if (uid) openMap(uid); else ctx.toast(ctx.t('请先打开一个页面。', 'Open a page first.'), 'warning');
    });

    const print = (uid: string) => {
      const host = document.createElement('div'); host.className = `rmm-root rs2-ui${ctx.dark() ? ' bp3-dark' : ''}`; document.body.append(host);
      const p = pageTitle(ctx, uid);
      const close = () => { off(); host.remove(); };
      const off = ctx.mount(host, <PrintDialog ctx={ctx} uid={uid} title={p?.[':node/title'] ?? (p?.[':block/string'] ?? '').slice(0, 40)} onClose={close} />);
    };
    ctx.pageMenu('导出 PDF…', 'Export PDF…', uid => print(uid));
    // Public API for scripting and E2E (removed on unload).
    (window as any).roamSuiteMindmap = { buildPrintHtml: (uid: string | string[], options = {}) => buildPrintHtml(ctx, uid, { ...defaultPrint, ...options }), binderSources: (uid: string) => binderSources(ctx, uid), openMap, print, shortcuts };
    ctx.dispose(() => { delete (window as any).roamSuiteMindmap; });
    ctx.blockMenu('导出 PDF…', 'Export PDF…', uid => print(uid));
    ctx.palette('把当前页面导出为 PDF', 'Export this page as PDF', async () => {
      const uid = await ctx.api.ui.mainWindow.getOpenPageOrBlockUid();
      if (uid) print(uid); else ctx.toast(ctx.t('请先打开一个页面。', 'Open a page first.'), 'warning');
    });
  },
});
