// Standalone SVG/PNG exports drawn from the layout (plain text labels, wrapped to the node width).
import { index, plain } from './model.ts';
import type { Layout, MapNode } from './model.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

function wrap(text: string, width: number): string[] {
  const ctx = document.createElement('canvas').getContext('2d')!; ctx.font = FONT;
  const lines: string[] = []; let line = '';
  // Break between words, or between any characters for CJK text.
  for (const token of text.match(/[　-鿿＀-￯]|[^\s　-鿿＀-￯]+|\s+/g) ?? []) {
    const next = line + token;
    if (ctx.measureText(next.trim()).width > width && line.trim()) { lines.push(line.trim()); line = token.trimStart(); } else line = next;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.length ? lines : [''];
}

export function toSvg(tree: MapNode, placed: Layout, colors: { fg: string; line: string; node: string; border: string }): string {
  const pad = 24, { byUid } = index(tree);
  const parts: string[] = [];
  for (const l of placed.links) {
    const a = placed.nodes.get(l.from)!, b = placed.nodes.get(l.to)!;
    const x1 = (b.side === 1 ? a.x + a.w : a.x) + pad, y1 = a.y + a.h / 2 + pad, x2 = (b.side === 1 ? b.x : b.x + b.w) + pad, y2 = b.y + b.h / 2 + pad, mx = (x1 + x2) / 2;
    parts.push(`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${colors.line}" stroke-width="1.5"/>`);
  }
  for (const p of placed.nodes.values()) {
    const node = byUid.get(p.uid); if (!node) continue;
    const root = p.parent === null;
    const lines = wrap(plain(node.text), p.w - 22);
    parts.push(`<rect x="${p.x + pad}" y="${p.y + pad}" width="${p.w}" height="${p.h}" rx="8" fill="${colors.node}" stroke="${root ? colors.fg : colors.border}" stroke-width="${root ? 2 : 1}"/>`);
    const lineH = 20, top = p.y + pad + (p.h - lines.length * lineH) / 2 + 15;
    lines.forEach((line, i) => parts.push(`<text x="${p.x + pad + 11}" y="${top + i * lineH}" font-family='-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif' font-size="14" font-weight="${root ? 700 : 400}" fill="${colors.fg}">${esc(line)}</text>`));
  }
  const w = Math.ceil(placed.width + pad * 2), h = Math.ceil(placed.height + pad * 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${colors.node}"/>${parts.join('')}</svg>`;
}

function save(name: string, blob: Blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const downloadText = (name: string, text: string, type: string) => save(name, new Blob([text], { type: `${type};charset=utf-8` }));

export async function downloadPng(name: string, svg: string, scale = 2) {
  const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas'); canvas.width = img.width * scale; canvas.height = img.height * scale;
  const c = canvas.getContext('2d')!; c.scale(scale, scale); c.drawImage(img, 0, 0);
  await new Promise<void>(resolve => canvas.toBlob(b => { if (b) save(name, b); resolve(); }, 'image/png'));
}
