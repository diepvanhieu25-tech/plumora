import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/diepvanhieu/workspace/plumora/frontend/package.json');
const { chromium } = require('playwright');

const DRAWIO_DIR = '/home/diepvanhieu/workspace/plumora/thesis/diagrams/drawio';
const OUT_DIR = '/home/diepvanhieu/workspace/plumora/thesis/assets/diagrams';
fs.mkdirSync(OUT_DIR, { recursive: true });

function decodeEntities(str) {
  return String(str ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseStyle(styleStr) {
  const map = {};
  let lastKey = '';
  for (const part of String(styleStr ?? '').split(';')) {
    if (!part) continue;
    if (lastKey === 'image' && part.startsWith('base64,')) {
      map.image = `${map.image};${part}`;
      continue;
    }
    const eq = part.indexOf('=');
    if (eq === -1) {
      lastKey = part.trim();
      map[lastKey] = '1';
    } else {
      lastKey = part.slice(0, eq).trim();
      map[lastKey] = part.slice(eq + 1).trim();
    }
  }
  return map;
}

function parseAttr(tag, attr) {
  const re = new RegExp(`\\b${attr}="([^"]*)"`);
  const m = tag.match(re);
  return m ? decodeEntities(m[1]) : '';
}

function parseDrawio(xmlText) {
  const modelTag = xmlText.match(/<mxGraphModel[^>]*>/)?.[0] ?? '';
  const pageWidth = Number(parseAttr(modelTag, 'pageWidth') || 1440);
  const pageHeight = Number(parseAttr(modelTag, 'pageHeight') || 900);

  const cells = [];
  const cellRegex = /<mxCell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/mxCell>)/g;
  let m;
  while ((m = cellRegex.exec(xmlText)) !== null) {
    const attrs = m[1];
    const inner = m[2] || '';
    const id = parseAttr(attrs, 'id');
    if (id === '0' || id === '1') continue;
    const value = parseAttr(attrs, 'value');
    const style = parseStyle(parseAttr(attrs, 'style'));
    const parent = parseAttr(attrs, 'parent') || '1';
    const isVertex = parseAttr(attrs, 'vertex') === '1';
    const isEdge = parseAttr(attrs, 'edge') === '1';
    const source = parseAttr(attrs, 'source');
    const target = parseAttr(attrs, 'target');

    const geoMatch = inner.match(/<mxGeometry\b([^>]*?)(?:\/>|>([\s\S]*?)<\/mxGeometry>)/);
    const geoAttrs = geoMatch?.[1] || '';
    const geoInner = geoMatch?.[2] || '';
    const x = Number(parseAttr(geoAttrs, 'x') || 0);
    const y = Number(parseAttr(geoAttrs, 'y') || 0);
    const w = Number(parseAttr(geoAttrs, 'width') || 0);
    const h = Number(parseAttr(geoAttrs, 'height') || 0);

    const points = [];
    const ptRegex = /<mxPoint\b([^>]*?)\/>/g;
    let pm;
    while ((pm = ptRegex.exec(geoInner)) !== null) {
      points.push([
        Number(parseAttr(pm[1], 'x') || 0),
        Number(parseAttr(pm[1], 'y') || 0),
      ]);
    }

    cells.push({ id, value, style, parent, isVertex, isEdge, source, target, x, y, w, h, points });
  }
  return { pageWidth, pageHeight, cells };
}

function htmlLinesToTspans(htmlValue) {
  const normalized = String(htmlValue ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n');
  return normalized.map((line) => {
    const isBold = /<(b|strong)>/i.test(line);
    const isItalic = /<(i|em)>/i.test(line);
    const isMuted = /<span class="muted">/i.test(line);
    const clean = line.replace(/<\/?(b|i|strong|em|span)(?:\s+[^>]*)?>/gi, '');
    return { text: clean, isBold, isItalic, isMuted };
  });
}

function buildRoundedOrthogonalPath(pts, radius = 5) {
  if (pts.length < 2) return '';
  if (pts.length === 2) {
    return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
      continue;
    }
    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr[0] - (v1x / len1) * r;
    const p1y = curr[1] - (v1y / len1) * r;
    const p2x = curr[0] + (v2x / len2) * r;
    const p2y = curr[1] + (v2y / len2) * r;
    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr[0].toFixed(1)} ${curr[1].toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

function renderSvgFromDrawio(xmlText) {
  const { pageWidth, pageHeight, cells } = parseDrawio(xmlText);
  const byId = new Map(cells.map((c) => [c.id, c]));

  function absRect(c) {
    let ax = c.x;
    let ay = c.y;
    let cur = c.parent;
    while (cur && byId.has(cur)) {
      const p = byId.get(cur);
      ax += p.x;
      ay += p.y;
      cur = p.parent;
    }
    return { x: ax, y: ay, w: c.w, h: c.h };
  }

  const vertices = cells.filter((c) => c.isVertex);
  const edges = cells.filter((c) => c.isEdge);

  // Collect all unique stroke colors used on edges so markers match cleanly
  const edgeColors = new Set(['#334155', '#1E3A5F', '#1D4ED8', '#0F766E', '#4F46E5', '#D97706', '#B45309', '#DC2626', '#475569']);
  for (const e of edges) {
    if (e.style.strokeColor) edgeColors.add(e.style.strokeColor.toUpperCase());
  }
  const markerIdFor = (hex) => 'arr-' + String(hex || '#334155').replace('#', '').toLowerCase();
  const markerKeyFor = (prefix, hex) => `${prefix}-` + String(hex || '#334155').replace('#', '').toLowerCase();
  const defsMarkers = Array.from(edgeColors)
    .map((hex) => {
      const id = markerIdFor(hex);
      const openId = markerKeyFor('open-arr', hex);
      const dFillId = markerKeyFor('diamond-fill', hex);
      const dOpenId = markerKeyFor('diamond-open', hex);
      return `<marker id="${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="${hex}"/>
      </marker>
      <marker id="${openId}" viewBox="0 0 10 10" refX="8.8" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
        <path d="M 1.5 1.5 L 9.2 5 L 1.5 8.5" fill="none" stroke="${hex}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </marker>
      <marker id="${dFillId}" viewBox="0 0 14 12" refX="13" refY="6" markerWidth="12" markerHeight="10" orient="auto-start-reverse">
        <path d="M 1 6 L 7 1.8 L 13 6 L 7 10.2 z" fill="${hex}" stroke="${hex}" stroke-width="1.2"/>
      </marker>
      <marker id="${dOpenId}" viewBox="0 0 14 12" refX="13" refY="6" markerWidth="12" markerHeight="10" orient="auto-start-reverse">
        <path d="M 1 6 L 7 1.8 L 13 6 L 7 10.2 z" fill="#FFFFFF" stroke="${hex}" stroke-width="1.4"/>
      </marker>`;
    })
    .join('\n    ');

  const vertexSvg = vertices
    .map((v) => {
      const { x, y, w, h } = absRect(v);
      const s = v.style;
      const fill = s.fillColor === 'none' ? 'none' : (s.fillColor || '#FFFFFF');
      const stroke = s.strokeColor === 'none' ? 'none' : (s.strokeColor || '#1E3A5F');
      const sw = stroke === 'none' ? 0 : Number(s.strokeWidth || 1.4);
      const dashed = s.dashed === '1' ? ` stroke-dasharray="${s.dashPattern ? s.dashPattern.replace(/\s+/g, ',') : '6,4'}"` : '';
      const rounded = s.rounded === '1';
      const rx = rounded ? Math.min(10, (Number(s.arcSize || 8) / 100) * Math.min(w, h) + 3) : 0;

      // Pure embedded SVG / data-URI icon shape (inline SVG when base64 SVG so Chromium renders synchronously at vector crispness)
      if (s.shape === 'image' && s.image) {
        const prefix = 'data:image/svg+xml;base64,';
        if (s.image.startsWith(prefix)) {
          const decoded = Buffer.from(s.image.slice(prefix.length), 'base64').toString('utf-8');
          const vbMatch = decoded.match(/viewBox="([^"]+)"/i);
          const vb = vbMatch ? vbMatch[1] : `0 0 ${w} ${h}`;
          const innerSvg = decoded.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>[\s\S]*$/i, '');
          return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}">${innerSvg}</svg>`;
        }
        const href = escXml(s.image);
        return `<g><image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></g>`;
      }

      // AWS / Azure style Zone container with top-left corner pill tab
      if (s.zoneTab === '1') {
        const tabFill = s.tabFill || (stroke !== 'none' ? stroke : '#1E3A5F');
        const tabText = s.tabFontColor || '#FFFFFF';
        const tabH = Number(s.tabH || 26);
        const fontSize = Number(s.fontSize || 11.5);
        const rawText = String(v.value ?? '').replace(/<[^>]+>/g, '');
        const tabW = Number(s.tabW || Math.max(180, rawText.length * (fontSize * 0.6) + 46));
        const padLeft = Number(s.spacingLeft || 12);
        const containerEl = `<rect x="${x}" y="${y + 8}" width="${w}" height="${h - 8}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>`;
        const tabEl = `<rect x="${x + 12}" y="${y - 4}" width="${tabW}" height="${tabH}" rx="6" fill="${tabFill}"/>`;
        const textEl = `<text x="${x + 12 + padLeft}" y="${y - 4 + tabH / 2 + fontSize * 0.35}" text-anchor="start" font-size="${fontSize}" font-weight="700" fill="${tabText}">${escXml(rawText)}</text>`;
        return `<g>\n${containerEl}\n${tabEl}\n${textEl}\n</g>`;
      }

      let shapeEl = '';
      if (s.shape === 'cylinder3') {
        const ry = Math.min(11, Math.max(7, h * 0.09));
        const capFill = s.capFill || (fill === '#FFFFFF' ? '#EEF7F5' : '#DDF3EE');
        shapeEl = `
          <path d="M ${x} ${y + ry} L ${x} ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + h - ry} L ${x + w} ${y + ry} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>
          <ellipse cx="${x + w / 2}" cy="${y + ry}" rx="${w / 2}" ry="${ry}" fill="${capFill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>
        `;
      } else if (s.shape === 'mxgraph.flowchart.direct_data') {
        const capRx = Math.min(12, Math.max(7, w * 0.065));
        const capFill = s.capFill || '#DDF3EE';
        shapeEl = `
          <path d="M ${x + capRx} ${y} L ${x + w - capRx} ${y} A ${capRx} ${h / 2} 0 0 1 ${x + w - capRx} ${y + h} L ${x + capRx} ${y + h} A ${capRx} ${h / 2} 0 0 1 ${x + capRx} ${y} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>
          <ellipse cx="${x + w - capRx}" cy="${y + h / 2}" rx="${capRx}" ry="${h / 2}" fill="${capFill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>
        `;
      } else if (s.shape === 'rhombus') {
        const cx = x + w / 2;
        const cy = y + h / 2;
        shapeEl = `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>`;
      } else if (s.shape === 'process') {
        const inset = Number(s.size || 10);
        shapeEl = `
          <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>
          <line x1="${x + inset}" y1="${y}" x2="${x + inset}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}"/>
          <line x1="${x + w - inset}" y1="${y}" x2="${x + w - inset}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}"/>
        `;
      } else if (s.shape === 'ellipse') {
        shapeEl = `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>`;
      } else {
        shapeEl = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashed}/>`;
      }

      if (!v.value) {
        return `<g>\n${shapeEl}\n</g>`;
      }

      const lines = htmlLinesToTspans(v.value);
      const fontSize = Number(s.fontSize || 11.5);
      const fontColor = s.fontColor || '#0F172A';
      const mutedColor = s.mutedColor || '#475569';
      const globalBold = s.fontStyle === '1';
      const align = s.align || 'center';
      const valign = s.verticalAlign || 'middle';
      const padLeft = Number(s.spacingLeft ?? 10);
      const padRight = Number(s.spacingRight ?? 10);
      const padTop = Number(s.spacingTop ?? 6);
      const lineH = Math.round(fontSize * 1.42);

      let textX = x + w / 2;
      let anchor = 'middle';
      if (align === 'left') {
        textX = x + padLeft;
        anchor = 'start';
      } else if (align === 'right') {
        textX = x + w - padRight;
        anchor = 'end';
      } else if (s.shape === 'mxgraph.flowchart.direct_data') {
        const capRx = Math.min(12, Math.max(7, w * 0.065));
        textX = x + (w - capRx) / 2;
      }

      const totalTextH = lines.length * lineH;
      let startY;
      if (valign === 'top') {
        startY = y + padTop + fontSize * 0.9;
      } else {
        let cy = y + h / 2;
        if (s.shape === 'cylinder3') {
          const ry = Math.min(11, Math.max(7, h * 0.09));
          cy = y + ry * 1.6 + (h - ry * 1.6) / 2;
        }
        startY = cy - totalTextH / 2 + fontSize * 0.85;
      }

      const textEls = lines
        .map((ln, idx) => {
          const fw = globalBold || ln.isBold ? '700' : '400';
          const fs = ln.isItalic ? ' font-style="italic"' : '';
          const col = ln.isMuted ? mutedColor : fontColor;
          const sz = ln.isMuted ? Math.max(9.5, fontSize - 1) : fontSize;
          return `<text x="${textX}" y="${startY + idx * lineH}" text-anchor="${anchor}" font-size="${sz}" font-weight="${fw}"${fs} fill="${col}">${escXml(ln.text)}</text>`;
        })
        .join('\n');

      return `<g>\n${shapeEl}\n${textEls}\n</g>`;
    })
    .join('\n');

  const edgeSvg = edges
    .map((e) => {
      const src = byId.get(e.source);
      const tgt = byId.get(e.target);
      if (!src || !tgt) return '';
      const sr = absRect(src);
      const tr = absRect(tgt);
      const s = e.style;
      const stroke = s.strokeColor || '#334155';
      const sw = Number(s.strokeWidth || 1.5);
      const dashed = s.dashed === '1' ? ` stroke-dasharray="${s.dashPattern ? s.dashPattern.replace(/\s+/g, ',') : '6,4'}"` : '';

      const ex = sr.x + sr.w * Number(s.exitX ?? 0.5);
      const ey = sr.y + sr.h * Number(s.exitY ?? 1);
      const tx = tr.x + tr.w * Number(s.entryX ?? 0.5);
      const ty = tr.y + tr.h * Number(s.entryY ?? 0);

      const pts = [[ex, ey]];
      if (e.points && e.points.length > 0) {
        for (const wp of e.points) {
          const prev = pts[pts.length - 1];
          if (Math.abs(prev[0] - wp[0]) > 1 && Math.abs(prev[1] - wp[1]) > 1) {
            if (Number(s.exitY) === 0 || Number(s.exitY) === 1) {
              pts.push([prev[0], wp[1]]);
            } else {
              pts.push([wp[0], prev[1]]);
            }
          }
          pts.push(wp);
        }
        const last = pts[pts.length - 1];
        if (Math.abs(last[0] - tx) > 1 && Math.abs(last[1] - ty) > 1) {
          if (Number(s.entryY) === 0 || Number(s.entryY) === 1) {
            pts.push([tx, last[1]]);
          } else {
            pts.push([last[0], ty]);
          }
        }
      } else if (Math.abs(ex - tx) > 1 && Math.abs(ey - ty) > 1) {
        if (Number(s.exitY) === 0 || Number(s.exitY) === 1) {
          const midY = (ey + ty) / 2;
          pts.push([ex, midY], [tx, midY]);
        } else {
          const midX = (ex + tx) / 2;
          pts.push([midX, ey], [midX, ty]);
        }
      }
      pts.push([tx, ty]);

      const cleanPts = [];
      for (const p of pts) {
        const prev = cleanPts[cleanPts.length - 1];
        if (!prev || Math.abs(prev[0] - p[0]) > 0.5 || Math.abs(prev[1] - p[1]) > 0.5) {
          cleanPts.push(p);
        }
      }

      const dPath = buildRoundedOrthogonalPath(cleanPts, 5);
      const mId = markerIdFor(stroke);
      let endAttr = '';
      if (s.endArrow === 'open') {
        endAttr = ` marker-end="url(#${markerKeyFor('open-arr', stroke)})"`;
      } else if (s.endArrow !== 'none') {
        endAttr = ` marker-end="url(#${mId})"`;
      }
      let startAttr = '';
      if (s.startArrow === 'classic') {
        startAttr = ` marker-start="url(#${mId})"`;
      } else if (s.startArrow === 'diamondThin') {
        const dKey = s.startFill === '0' ? 'diamond-open' : 'diamond-fill';
        startAttr = ` marker-start="url(#${markerKeyFor(dKey, stroke)})"`;
      }

      let labelEl = '';
      if (e.value) {
        let bestSegIdx = 0;
        const mode = s.labelSeg || 'longest';
        if (mode === 'first') {
          bestSegIdx = 0;
        } else if (mode === 'last') {
          bestSegIdx = Math.max(0, cleanPts.length - 2);
        } else {
          let bestLen = -1;
          for (let i = 0; i < cleanPts.length - 1; i++) {
            const len = Math.hypot(cleanPts[i + 1][0] - cleanPts[i][0], cleanPts[i + 1][1] - cleanPts[i][1]);
            if (len > bestLen) {
              bestLen = len;
              bestSegIdx = i;
            }
          }
        }
        const pA = cleanPts[bestSegIdx];
        const pB = cleanPts[bestSegIdx + 1];
        const mx = s.labelX !== undefined ? Number(s.labelX) : (pA[0] + pB[0]) / 2;
        const my = s.labelY !== undefined ? Number(s.labelY) : (pA[1] + pB[1]) / 2;
        const lblLines = String(e.value).replace(/<br\s*\/?>/gi, '\n').split('\n');
        const fSize = Number(s.fontSize || 10.5);
        const maxChars = Math.max(...lblLines.map((l) => l.length));
        const bw = Math.max(36, maxChars * (fSize * 0.58) + 14);
        const lineH = fSize * 1.28;
        const bh = lblLines.length * lineH + 7;
        const startLy = my - ((lblLines.length - 1) * lineH) / 2 + fSize * 0.35;
        const lblWeight = s.labelBold === '1' ? '700' : '500';
        const txtLines = lblLines
          .map(
            (ln, idx) =>
              `<text x="${mx}" y="${startLy + idx * lineH}" text-anchor="middle" font-size="${fSize}" font-weight="${lblWeight}" fill="${s.fontColor || '#1E293B'}">${escXml(ln)}</text>`,
          )
          .join('\n');
        const lblBorder = s.labelBorder || '#E2E8F0';
        labelEl = `
          <rect x="${mx - bw / 2}" y="${my - bh / 2}" width="${bw}" height="${bh}" rx="4" fill="${s.labelBackgroundColor || '#FFFFFF'}" stroke="${lblBorder}" stroke-width="0.8"/>
          ${txtLines}
        `;
      }

      return `<g>
        <path d="${dPath}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dashed}${endAttr}${startAttr}/>
        ${labelEl}
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}" viewBox="0 0 ${pageWidth} ${pageHeight}" font-family="'DejaVu Sans', Arial, sans-serif">
  <defs>
    ${defsMarkers}
  </defs>
  <rect width="${pageWidth}" height="${pageHeight}" fill="#FFFFFF"/>
  ${vertexSvg}
  ${edgeSvg}
</svg>`;
}

function findChromiumExecutable() {
  const home = process.env.HOME || '/home/diepvanhieu';
  const cacheDir = path.join(home, '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  const dirs = fs.readdirSync(cacheDir).sort().reverse();
  for (const d of dirs) {
    if (d.startsWith('chromium-')) {
      const candidate = path.join(cacheDir, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
    if (d.startsWith('chromium_headless_shell-')) {
      const candidate = path.join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

async function main() {
  const files = fs.readdirSync(DRAWIO_DIR).filter((f) => f.endsWith('.drawio')).sort();
  if (!files.length) throw new Error('No .drawio files found');

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    for (const file of files) {
      const xml = fs.readFileSync(path.join(DRAWIO_DIR, file), 'utf-8');
      const { pageWidth, pageHeight } = parseDrawio(xml);
      const svg = renderSvgFromDrawio(xml);
      const outPng = path.join(OUT_DIR, file.replace(/\.drawio$/, '.png'));

      const page = await browser.newPage({
        viewport: { width: pageWidth, height: pageHeight },
        deviceScaleFactor: 2,
      });
      await page.setContent(
        `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fff;overflow:hidden;">${svg}</body></html>`,
        { waitUntil: 'load' },
      );
      await page.screenshot({ path: outPng, type: 'png' });
      await page.close();
      console.log('Rendered:', outPng, `${pageWidth}x${pageHeight}@2x`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
