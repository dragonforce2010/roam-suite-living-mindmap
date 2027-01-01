# Roam Suite: Living Mindmap & PDF

**Turn any outline into a mind map you can actually edit, right inside the page. Drag a node and your real blocks move. Also saves pages as searchable PDFs, made on your computer.**

![Roam Suite: Living Mindmap & PDF](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/market.gif)

- 🧠 **Type `/Mind map`, and the outline becomes a map.**
- ✋ **Drag, type, fold.** Every change is a change to your real blocks, and Roam's undo works.
- 📄 **PDFs that look right.** Live preview, real text, or a whole binder with contents.

![Living mind map](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/hero.webp)

**▶ Watch the walkthrough** (this extension starts at 0:30): [https://youtu.be/adLNlHr05ag?t=30](https://youtu.be/adLNlHr05ag?t=30)

[![Roam Suite 1.1 walkthrough](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/video-thumbnail.webp)](https://youtu.be/adLNlHr05ag?t=30)

[简体中文说明](https://github.com/dragonforce2010/roam-suite-living-mindmap/blob/main/README.zh-CN.md)

## Why it is different

| | Workbench mind map | Plexus Diagram | Export or Import Document | **Living Mindmap & PDF** |
|---|---|---|---|---|
| Where it lives | a bottom panel | a whiteboard block | a command | **inside your page, in place of `{{mindmap}}`** |
| Edits your outline | read-only | cards you place by hand | – | **Tab, Enter, drag, Alt+↑↓, cut and paste — real blocks, ⌘Z** |
| Stays in sync | press refresh | follows on request | – | **live, folds synced with the outline** |
| Renders Roam | raw `[[ ]]`, `{{ }}`, LaTeX | yes | – | **maths, references, tasks, tables, images** |
| PDF | – | – | sent to a server | **made on your computer, live preview, binders with contents** |

- **A mind map inside your page.** Type `/Mind map` (or `{{mindmap}}`) in a block: its children become a live map right there. Edit text, add, move, fold and delete nodes; every change is a change to your outline, and Roam's undo works.
- **Built for thinking, not just looking.** Branch colours, three layouts (to the right, both sides, top-down org chart), **F** to focus one branch with a breadcrumb, **/** to find a node, multi-select with Shift-click and drag a group, **⌘X / ⌘V** to move branches.
- **Folding is shared.** Fold a node in the map and it folds in the outline too. *Show the map only* folds the outline under the map so nothing is shown twice.
- **Beyond one block.** Open any page or block full screen, put Roam's own outline beside the map, or map a page's **linked references** (pages that mention it, then the blocks).
- **PDF with real text.** Any page through the browser's print engine: selectable, searchable text, working links, tables, maths, task boxes, page numbers. A live preview shows the result as you change options. **Binders** put this page and the pages it links to — or a whole namespace — into one PDF with a cover and contents. Markdown and HTML export too. Nothing leaves your computer.
- **Small and native.** About 140 KB, no bundled mind-map or PDF libraries; light and dark themes follow Roam; English and 简体中文.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Living Mindmap & PDF** and click **Install**.
3. Type `/Mind map` in any block that has children.

## Using it

### Edit in the map

![Editing in the map](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/edit.gif)

Click a node to select it (Roam stays out of edit mode). **Tab** adds a child, **Enter** a sibling, **F2** or a double-click edits, **Space** folds, **Delete** removes (with a preview when it has children), **⌥↑ / ⌥↓** reorders, **⇧Tab** moves up a level. Drag a node onto another to make it a child (hold **Alt** to drop it as the next sibling). **?** lists every shortcut.

### Focus and find

![Focus and find](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/focus.gif)

Select a branch and press **F**: only that branch is shown, with a breadcrumb back. Press **/** and type to highlight matches; **Enter** jumps to the next.

### Layouts

![Layouts](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/layouts.gif)

The layout menu switches between *To the right*, *Both sides* and *Top-down (org chart)*, and turns branch colours on or off. Export to Markdown, OPML, SVG or PNG from **Export**.

<img src="https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/layouts.webp" alt="Both-sides layout in full screen" width="720">

### PDF, binders and other formats

![PDF export](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/pdf.gif)

Right-click a page title or bullet → **Export PDF…**. Pick paper, orientation, margins, font size, bullets, page numbers, linked references, collapsed blocks and attribute lines while the preview updates. Choose **With linked pages** or **Whole namespace** for a binder with a cover and contents. **Print / Save as PDF** opens the print dialog; **Other formats** saves Markdown or HTML.

<img src="https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/pdf-page.webp" alt="A page of the exported PDF" width="420">

## What it writes

Only what you do in the map: creating, editing, moving, folding and deleting the blocks you act on (deleting a branch is previewed, and you can undo it from the message or with ⌘Z / Ctrl+Z). The PDF and other exports read your page and write nothing.

## Credits

Original implementation. The idea of an outline-driven mind map comes from [logseq-plugin-mark-map](https://github.com/vipzhicheng/logseq-plugin-mark-map); the PDF options from [logseq-pdf-export](https://github.com/sawhney17/logseq-pdf-export).

Part of **Roam Suite**: [Graph Doctor](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [Living Mindmap & PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [Listening Notes](https://github.com/dragonforce2010/roam-suite-listening-notes)

## Build from source

Roam Depot runs `build.sh` at the repository root, which builds the unminified
`extension.js` from `source/` (this extension's package, the shared packages it imports,
their unit tests and upstream provenance in `source/docs/upstreams/`). To reproduce:

```bash
./build.sh
shasum -a 256 extension.js   # matches sha256 in build.json
```
