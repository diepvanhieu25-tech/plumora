/**
 * Shared crisp UTF-8 SVG primitives for Plumora v11.3 graduation thesis UML, ERD,
 * Swimlane, Robustness, Sequence, Class, and Physical DB diagrams.
 */

export const FONT = "'Be Vietnam Pro', 'DejaVu Sans', Arial, sans-serif";
export const MONO = "'JetBrains Mono', 'DejaVu Sans Mono', monospace";

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function wrapText(text, maxChars = 26) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export function svgShell(width, height, title, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
    </marker>
    <marker id="arrow-navy" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1F4E79"/>
    </marker>
    <marker id="arrow-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E"/>
    </marker>
    <marker id="arrow-amber" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#B45309"/>
    </marker>
    <marker id="open-arrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="9" markerHeight="9" orient="auto">
      <path d="M 1 1 L 10 6 L 1 11" fill="none" stroke="#334155" stroke-width="1.6"/>
    </marker>
    <marker id="inherit" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="11" markerHeight="11" orient="auto">
      <path d="M 1 1 L 12 7 L 1 13 z" fill="#FFFFFF" stroke="#1F4E79" stroke-width="1.6"/>
    </marker>
    <marker id="diamond-comp" viewBox="0 0 16 12" refX="1" refY="6" markerWidth="12" markerHeight="10" orient="auto">
      <path d="M 1 6 L 8 1 L 15 6 L 8 11 z" fill="#1F4E79" stroke="#1F4E79" stroke-width="1.2"/>
    </marker>
    <marker id="diamond-agg" viewBox="0 0 16 12" refX="1" refY="6" markerWidth="12" markerHeight="10" orient="auto">
      <path d="M 1 6 L 8 1 L 15 6 L 8 11 z" fill="#FFFFFF" stroke="#1F4E79" stroke-width="1.4"/>
    </marker>
    <filter id="card-shadow" x="-3%" y="-3%" width="106%" height="108%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.06"/>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="#FFFFFF"/>
  <rect x="8" y="8" width="${width - 16}" height="${height - 16}" rx="10" fill="#FAFCFF" stroke="#E2E8F0" stroke-width="1.2"/>
  ${title ? `<text x="${width / 2}" y="34" text-anchor="middle" font-size="16" font-weight="700" fill="#0F172A">${esc(title)}</text>` : ''}
  ${body}
</svg>`;
}

export function centeredLines(x, y, lines, { size = 11.5, weight = 500, color = '#0F172A', lineH = 15, mono = false } = {}) {
  const startY = y - ((lines.length - 1) * lineH) / 2;
  return lines
    .map(
      (ln, idx) =>
        `<text x="${x}" y="${startY + idx * lineH}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="${weight}" fill="${color}"${mono ? ` font-family="${MONO}"` : ''}>${esc(ln)}</text>`,
    )
    .join('\n');
}

export function labelPill(x, y, text, color = '#334155', bg = '#FFFFFF', border = '#E2E8F0') {
  const lines = Array.isArray(text) ? text : [text];
  const maxLen = Math.max(...lines.map((l) => l.length));
  const w = Math.max(36, maxLen * 6.5 + 14);
  const h = lines.length * 14 + 6;
  return `
    <g>
      <rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="5" fill="${bg}" stroke="${border}" stroke-width="0.9"/>
      ${centeredLines(x, y, lines, { size: 10, weight: 600, color, lineH: 13 })}
    </g>
  `;
}

export function arrowLine(x1, y1, x2, y2, label = '', opts = {}) {
  const stroke = opts.stroke || '#334155';
  const dash = opts.dashed ? ' stroke-dasharray="5,4"' : '';
  const marker = opts.marker || 'url(#arrow)';
  const sw = opts.width || 1.6;
  const path = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}"${dash} marker-end="${marker}"/>`;
  if (!label) return path;
  const lx = opts.lx ?? (x1 + x2) / 2;
  const ly = opts.ly ?? (y1 + y2) / 2;
  return `${path}\n${labelPill(lx, ly, label, stroke)}`;
}

export function elbowArrow(points, label = '', opts = {}) {
  const stroke = opts.stroke || '#334155';
  const dash = opts.dashed ? ' stroke-dasharray="5,4"' : '';
  const marker = opts.marker !== undefined ? opts.marker : 'url(#arrow)';
  const sw = opts.width || 1.6;
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
  const path = `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}${marker ? ` marker-end="${marker}"` : ''}/>`;
  if (!label) return path;
  const mid = points[Math.floor(points.length / 2)];
  const prev = points[Math.max(0, Math.floor(points.length / 2) - 1)];
  const lx = opts.lx ?? (mid[0] + prev[0]) / 2;
  const ly = opts.ly ?? (mid[1] + prev[1]) / 2;
  return `${path}\n${labelPill(lx, ly, label, stroke)}`;
}

export function actorGlyph(cx, cy, label, color = '#1F4E79') {
  const lines = wrapText(label, 18);
  return `
    <g>
      <circle cx="${cx}" cy="${cy - 22}" r="11" fill="#F0F7FF" stroke="${color}" stroke-width="2"/>
      <line x1="${cx}" y1="${cy - 11}" x2="${cx}" y2="${cy + 14}" stroke="${color}" stroke-width="2"/>
      <line x1="${cx - 16}" y1="${cy - 2}" x2="${cx + 16}" y2="${cy - 2}" stroke="${color}" stroke-width="2"/>
      <line x1="${cx}" y1="${cy + 14}" x2="${cx - 12}" y2="${cy + 32}" stroke="${color}" stroke-width="2"/>
      <line x1="${cx}" y1="${cy + 14}" x2="${cx + 12}" y2="${cy + 32}" stroke="${color}" stroke-width="2"/>
      ${centeredLines(cx, cy + 48, lines, { size: 11.5, weight: 700, color: '#0F172A', lineH: 14 })}
    </g>
  `;
}

export function useCaseOval(cx, cy, rx, ry, title, fill = '#F0F7FF', stroke = '#1F4E79') {
  const lines = wrapText(title, Math.max(16, Math.floor(rx / 4.2)));
  return `
    <g filter="url(#card-shadow)">
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
      ${centeredLines(cx, cy, lines, { size: 11, weight: 600, color: '#0F172A', lineH: 14 })}
    </g>
  `;
}

export function actionBox(cx, cy, w, h, text, opts = {}) {
  const fill = opts.fill || '#F8FAFC';
  const stroke = opts.stroke || '#1F4E79';
  const lines = wrapText(text, Math.max(16, Math.floor((w - 18) / 6.3)));
  return `
    <g filter="url(#card-shadow)">
      <rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${opts.rx ?? 12}" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
      ${centeredLines(cx, cy, lines, { size: opts.size || 11, weight: opts.weight || 600, color: opts.color || '#0F172A', lineH: 14.5 })}
    </g>
  `;
}

export function decisionDiamond(cx, cy, w, h, text) {
  const lines = wrapText(text, 16);
  return `
    <g filter="url(#card-shadow)">
      <polygon points="${cx},${cy - h / 2} ${cx + w / 2},${cy} ${cx},${cy + h / 2} ${cx - w / 2},${cy}" fill="#FFFBEB" stroke="#B45309" stroke-width="1.7"/>
      ${centeredLines(cx, cy, lines, { size: 10.5, weight: 700, color: '#78350F', lineH: 13 })}
    </g>
  `;
}

export function startNode(cx, cy) {
  return `<circle cx="${cx}" cy="${cy}" r="11" fill="#0F172A"/>`;
}

export function endNode(cx, cy) {
  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="13" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="8" fill="#0F172A"/>
    </g>
  `;
}

/** True ICONIX / UML Robustness Stereotype Nodes: actor | boundary | control | entity */
export function robustnessNode(cx, cy, kind, label) {
  const lines = wrapText(label, 20);
  let glyph = '';
  if (kind === 'actor') {
    return actorGlyph(cx, cy, label, '#1F4E79');
  } else if (kind === 'boundary') {
    glyph = `
      <line x1="${cx - 28}" y1="${cy - 18}" x2="${cx - 28}" y2="${cy + 18}" stroke="#0F766E" stroke-width="2.4"/>
      <line x1="${cx - 28}" y1="${cy}" x2="${cx - 18}" y2="${cy}" stroke="#0F766E" stroke-width="2.2"/>
      <circle cx="${cx + 4}" cy="${cy}" r="22" fill="#ECFDF5" stroke="#0F766E" stroke-width="2.2"/>
      <text x="${cx + 4}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#065F46">&lt;&lt;B&gt;&gt;</text>
    `;
  } else if (kind === 'control') {
    glyph = `
      <circle cx="${cx}" cy="${cy}" r="22" fill="#EFF6FF" stroke="#1F4E79" stroke-width="2.2"/>
      <path d="M ${cx - 6} ${cy - 22} L ${cx + 3} ${cy - 28} L ${cx + 3} ${cy - 16} z" fill="#1F4E79"/>
      <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#1E3A8A">&lt;&lt;C&gt;&gt;</text>
    `;
  } else if (kind === 'entity') {
    glyph = `
      <circle cx="${cx}" cy="${cy - 2}" r="21" fill="#FFFBEB" stroke="#B45309" stroke-width="2.2"/>
      <line x1="${cx - 24}" y1="${cy + 22}" x2="${cx + 24}" y2="${cy + 22}" stroke="#B45309" stroke-width="2.5"/>
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="#92400E">&lt;&lt;E&gt;&gt;</text>
    `;
  }
  return `
    <g>
      ${glyph}
      ${centeredLines(cx, cy + 40, lines, { size: 11, weight: 600, color: '#0F172A', lineH: 13.5 })}
    </g>
  `;
}

/** High-clarity UML Sequence Diagram builder */
export function buildSequenceSvg({ title, participants, messages, frames = [], width = 1240 }) {
  const colW = (width - 80) / participants.length;
  const xs = participants.map((_, i) => Math.round(40 + colW * i + colW / 2));
  const topY = 92;
  const stepH = 54;
  const msgStartY = 165;
  const bottomY = msgStartY + messages.length * stepH + 45;
  const height = bottomY + 55;

  let out = '';

  // Lifelines & headers
  participants.forEach((p, idx) => {
    const x = xs[idx];
    const isActor = p.type === 'actor';
    if (isActor) {
      out += `
        <circle cx="${x}" cy="64" r="9" fill="#EFF6FF" stroke="#1F4E79" stroke-width="1.8"/>
        <line x1="${x}" y1="73" x2="${x}" y2="90" stroke="#1F4E79" stroke-width="1.8"/>
        <line x1="${x - 12}" y1="80" x2="${x + 12}" y2="80" stroke="#1F4E79" stroke-width="1.8"/>
        <line x1="${x}" y1="90" x2="${x - 9}" y2="103" stroke="#1F4E79" stroke-width="1.8"/>
        <line x1="${x}" y1="90" x2="${x + 9}" y2="103" stroke="#1F4E79" stroke-width="1.8"/>
        ${centeredLines(x, 118, wrapText(p.label, 18), { size: 11, weight: 700, color: '#0F172A', lineH: 13 })}
      `;
    } else {
      const bw = Math.min(185, colW - 18);
      out += `
        <rect x="${x - bw / 2}" y="58" width="${bw}" height="46" rx="8" fill="${p.fill || '#F1F5F9'}" stroke="${p.stroke || '#1F4E79'}" stroke-width="1.5"/>
        ${centeredLines(x, 81, wrapText(p.label, 20), { size: 11, weight: 700, color: '#0F172A', lineH: 13.5 })}
      `;
    }
    out += `<line x1="${x}" y1="${isActor ? 132 : 104}" x2="${x}" y2="${bottomY}" stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="5,5"/>`;
    // Bottom participant box
    const bw = Math.min(175, colW - 20);
    out += `
      <rect x="${x - bw / 2}" y="${bottomY}" width="${bw}" height="32" rx="6" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.2"/>
      ${centeredLines(x, bottomY + 16, wrapText(p.label, 20), { size: 10, weight: 600, color: '#334155', lineH: 12 })}
    `;
  });

  // Optional alt/loop frames behind messages
  for (const fr of frames) {
    const x1 = xs[fr.fromCol] - 58;
    const x2 = xs[fr.toCol] + 58;
    const y1 = msgStartY + fr.startRow * stepH - 26;
    const y2 = msgStartY + fr.endRow * stepH + 20;
    out += `
      <rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="6" fill="none" stroke="#1F4E79" stroke-width="1.3" stroke-dasharray="4,3"/>
      <rect x="${x1}" y="${y1}" width="${Math.max(76, fr.tag.length * 7 + 16)}" height="20" rx="3" fill="#1F4E79"/>
      <text x="${x1 + 8}" y="${y1 + 13}" font-size="10.5" font-weight="700" fill="#FFFFFF">${esc(fr.tag)}</text>
    `;
  }

  // Messages
  messages.forEach((m, i) => {
    const y = msgStartY + i * stepH;
    const x1 = xs[m.from];
    const x2 = xs[m.to];
    const num = `${i + 1}. `;
    const stroke = m.ret ? '#0F766E' : '#1F4E79';
    const dash = m.ret ? ' stroke-dasharray="5,4"' : '';
    if (m.from === m.to) {
      // Self call
      out += `
        <path d="M ${x1} ${y - 6} L ${x1 + 48} ${y - 6} L ${x1 + 48} ${y + 18} L ${x1 + 4} ${y + 18}" fill="none" stroke="${stroke}" stroke-width="1.6" marker-end="url(#arrow-navy)"/>
        ${labelPill(x1 + 108, y + 6, num + m.label, '#0F172A', '#FFFFFF', '#CBD5E1')}
      `;
    } else {
      const dir = x2 > x1 ? 1 : -1;
      out += `
        <rect x="${x1 - 4}" y="${y - 10}" width="8" height="22" rx="2" fill="#DBEAFE" stroke="#1F4E79" stroke-width="0.9"/>
        <rect x="${x2 - 4}" y="${y - 8}" width="8" height="22" rx="2" fill="#DBEAFE" stroke="#1F4E79" stroke-width="0.9"/>
        <line x1="${x1 + dir * 5}" y1="${y}" x2="${x2 - dir * 5}" y2="${y}" stroke="${stroke}" stroke-width="1.6"${dash} marker-end="${m.ret ? 'url(#arrow-teal)' : 'url(#arrow-navy)'}"/>
        ${labelPill((x1 + x2) / 2, y - 16, num + m.label, m.ret ? '#065F46' : '#0F172A', '#FFFFFF', '#E2E8F0')}
      `;
    }
  });

  return svgShell(width, height, title, out);
}
