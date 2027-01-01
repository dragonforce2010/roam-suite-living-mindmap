# 1.1.2

- Fixed: editing the root node removed `{{mindmap}}`, and with it the map. The macro now stays where it was.
- The root of a page map is no longer editable in the map. Rename the page from its title.
- An edit never overwrites text that changed elsewhere in the meantime. A message offers your version, with a preview.
- Keys typed in an embedded block or a code block inside a node stay there, and F2 needs a selected node.
- Fixed: undoing a deletion in the linked-references map restored nothing, and undoing several branches could change their order.
- Fixed: the PDF export failed for page titles with a backslash.
- Markdown and OPML exports include folded branches. *Hide attribute lines* keeps the children of a hidden line.
- The PDF preview and the printed page run in a sandbox without scripts.
- The linked-references map reads a block again only when it changes.
- Fixed: a node could stay blank after two quick changes.

# 1.1.1

- Fixed: Escape saved the edit instead of cancelling it, and Enter saved twice.
- Fixed: moving or deleting a node together with one of its children flattened the branch.
- In the linked-references map, nodes can no longer be moved to a place that does not exist in the outline.
- A Markdown table with uneven rows shows as text instead of breaking the map and the export.
- Enter that confirms Chinese or Japanese input no longer closes the edit.
- Deleting a branch can be undone from the message or with ⌘Z / Ctrl+Z. Deleted text is no longer kept in the extension's settings.
- PDF previews clean up what Roam rendered for them.

# 1.1.0

- Branch colours, depth typography, a toolbar that appears on hover (only Export and full screen stay pinned).
- Layouts: to the right, both sides, top-down org chart with leaf columns.
- Focus a branch (F) with a breadcrumb; find in the map (/); Alt+↑/↓ reorder; Shift+Tab outdent; Shift-click multi-select and group drag; ⌘X/⌘V to move branches; ? shortcut sheet.
- Folding writes Roam's open state, so the map and the outline agree; "Show the map only".
- Linked references as a mind map; Roam's outline beside the map in full view.
- Markdown tables and images render inside nodes.
- PDF: live preview with a page estimate; binders (this page with the pages it links to, or a whole namespace) with a cover and contents; Markdown and HTML export.
- PDF typesetting: block references stay inline, inline attributes print as labels, headings and tables print without bullets, tags muted.
- Fixes (seen in Roam): a blue frame around every map (class clash); the linked-references map could crash Roam; extensions now catch their own errors so Roam is never taken down.

# 1.0.0

First release.

- `{{mindmap}}` renders a block's children as a mind map inside the page and follows the outline live.
- Edit in the map: Enter / Tab / F2 / Delete, drag to reparent, ⌘Z to undo; branch deletions are previewed.
- Full-screen view, right or two-sided layout, Markdown / OPML / SVG / PNG export.
- PDF export through the browser's print engine: selectable text, tables, maths, page numbers, linked references.
