# Roam Suite: Living Mindmap & PDF

**A mind map that lives inside your page and edits your real blocks — plus PDF export with real, searchable text. For [Roam Research](https://roamresearch.com).**

![Living mind map](docs/media/hero.webp)

**▶ Watch the 1:28 walkthrough on YouTube** (this extension starts at 0:29): [https://youtu.be/9U-l6uJ6n90?t=29](https://youtu.be/9U-l6uJ6n90?t=29)

[![Roam Suite 1.0 walkthrough](docs/media/video-thumbnail.webp)](https://youtu.be/9U-l6uJ6n90?t=29)

[简体中文说明](README.zh-CN.md)

## Why

- **In the page, not in a popup.** Add `{{mindmap}}` to any block and its children render as a mind map right there. Change the outline and the map follows instantly.
- **Edit in the map.** Enter adds a sibling, Tab a child, F2 or double-click edits, Delete removes, drag a node onto another to move it. Every change is a normal block change: ⌘Z undoes it.
- **Roam renders the nodes.** Math, links, tags and block references look exactly as in your notes.
- **PDF with real text.** Export any page or block through the browser's print engine: selectable, searchable text, clickable links, tables, maths and page numbers. Nothing leaves your computer.
- **Small.** About 86 KB — no bundled mind-map or PDF libraries.
- **English and 简体中文**.

## Install

1. In Roam, open **Roam Depot** from the left sidebar.
2. Search for **Roam Suite: Living Mindmap & PDF** and click **Install**.

## Using it

### A mind map in your page

![Edit the outline in the map](docs/media/edit.gif)

1. In a block, type `/Mind map` (or write `{{mindmap}}`). Its child blocks become the map.
2. Click a node, then use the keyboard:

| Key | Action |
| --- | --- |
| Enter | New sibling below |
| Tab | New child |
| F2 / double-click | Edit text (Enter saves, Esc cancels) |
| Space | Fold or unfold the branch (only in the map) |
| Delete | Remove (branches are previewed first) |
| Arrow keys | Move between nodes |
| ⌘Z / Ctrl+Z | Undo |

3. Drag a node onto another to make it a child; hold Alt to drop it as the next sibling. Drag the background to pan, ⌘-scroll to zoom.

### Full screen and export

![Full screen, both sides, export](docs/media/full.gif)

Click ⤢ in the map, right-click a bullet → *Open as mind map*, or right-click a page title for the whole page. The toolbar switches between right-hand and two-sided layouts, expands or folds levels, and exports **Markdown**, **OPML** (MindNode, XMind…), **SVG** and **PNG**.

### PDF export

![PDF options](docs/media/pdf.gif)

Right-click a page title or bullet → **Export PDF…**, choose paper, margins, font size, bullets, page numbers, linked references, collapsed blocks and attribute lines, then **Print / Save as PDF** and pick *Save as PDF* in the print dialog.

<img src="docs/media/pdf-page.webp" alt="A page of the exported PDF" width="420">

## What it writes

Only the edits you make in the map (and `{{mindmap}}` when you insert it). Fold state and layout per map are kept in the extension's settings, not in your blocks.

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
