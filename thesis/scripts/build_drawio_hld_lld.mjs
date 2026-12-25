import fs from 'node:fs';
import path from 'node:path';
import { awsTileUri, outlineIconUri, PALETTE, verifyRequiredIcons } from './lucide_icons.mjs';

const OUT_DIR = '/home/diepvanhieu/workspace/plumora/thesis/diagrams/drawio';
fs.mkdirSync(OUT_DIR, { recursive: true });
verifyRequiredIcons();

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

class DrawioBuilder {
  constructor(name, width, height) {
    this.name = name;
    this.width = width;
    this.height = height;
    this.cells = [];
    this.nextId = 2;
  }

  _id() {
    return String(this.nextId++);
  }

  box({
    x,
    y,
    w,
    h,
    value = '',
    parent = '1',
    fill = '#FFFFFF',
    stroke = '#CBD5E1',
    strokeWidth = 1.4,
    fontColor = '#0F172A',
    mutedColor = '#475569',
    fontSize = 11.5,
    bold = false,
    dashed = false,
    dashPattern = '6 4',
    rounded = true,
    arcSize = 8,
    align = 'center',
    verticalAlign = 'middle',
    shape = '',
    spacingTop = 4,
    spacingLeft = 8,
    spacingRight = 8,
    extraStyle = '',
  }) {
    const id = this._id();
    const parts = [
      rounded ? `rounded=1;arcSize=${arcSize}` : 'rounded=0',
      'whiteSpace=wrap',
      'html=1',
      'shadow=0',
      'fontFamily=DejaVu Sans',
      `fontSize=${fontSize}`,
      `fontColor=${fontColor}`,
      `mutedColor=${mutedColor}`,
      `fillColor=${fill}`,
      `strokeColor=${stroke}`,
      `strokeWidth=${strokeWidth}`,
      `align=${align}`,
      `verticalAlign=${verticalAlign}`,
      `spacingTop=${spacingTop}`,
      `spacingLeft=${spacingLeft}`,
      `spacingRight=${spacingRight}`,
    ];
    if (bold) parts.push('fontStyle=1');
    if (dashed) parts.push(`dashed=1;dashPattern=${dashPattern}`);
    if (shape) parts.push(`shape=${shape}`);
    if (extraStyle) parts.push(extraStyle);

    this.cells.push({
      kind: 'vertex',
      id,
      parent,
      value,
      style: parts.join(';') + ';',
      x,
      y,
      w,
      h,
    });
    return id;
  }

  icon({ x, y, w, h, dataUri }) {
    const id = this._id();
    const style = `shape=image;verticalLabelPosition=bottom;labelBackgroundColor=default;verticalAlign=top;aspect=fixed;imageAspect=0;image=${dataUri};`;
    this.cells.push({
      kind: 'vertex',
      id,
      parent: '1',
      value: '',
      style,
      x,
      y,
      w,
      h,
    });
    return id;
  }

  titleBanner(title) {
    return this.box({
      x: 32,
      y: 16,
      w: this.width - 64,
      h: 36,
      value: title,
      fill: '#EEF2F7',
      stroke: '#1E3A5F',
      strokeWidth: 1.4,
      bold: true,
      fontSize: 13.5,
      fontColor: '#1E3A5F',
      arcSize: 6,
    });
  }

  /**
   * AWS/Azure-style side-tabbed horizontal tier (leaves 100% vertical space unobstructed).
   */
  leftTier({ x, y, w, h, title, icon, stroke = PALETTE.navy, fill = '#FAFCFF', tabFill = '#EFF4FA', iconColor = PALETTE.navy }) {
    const outer = this.box({
      x,
      y,
      w,
      h,
      value: '',
      fill,
      stroke,
      strokeWidth: 1.3,
      dashed: true,
      arcSize: 6,
    });
    const tabW = 140;
    this.box({
      x,
      y,
      w: tabW,
      h,
      value: '',
      fill: tabFill,
      stroke,
      strokeWidth: 1.3,
      arcSize: 6,
    });
    this.icon({
      x: x + Math.round((tabW - 26) / 2),
      y: y + Math.max(14, Math.round(h / 2) - 34),
      w: 26,
      h: 26,
      dataUri: outlineIconUri(icon, iconColor, 2.1),
    });
    this.box({
      x: x + 6,
      y: y + Math.max(44, Math.round(h / 2) - 4),
      w: tabW - 12,
      h: Math.min(56, h - 46),
      value: `<b>${title}</b>`,
      fill: 'none',
      stroke: 'none',
      fontSize: 10.5,
      fontColor: iconColor,
      align: 'center',
      verticalAlign: 'top',
      spacingTop: 2,
      spacingLeft: 2,
      spacingRight: 2,
    });
    return outer;
  }

  /**
   * Top-left Zone Container with Pill Tab & Lucide Outline Icon.
   */
  zone({ x, y, w, h, title, icon, stroke = PALETTE.navy, fill = '#FAFCFF', tabW = 360, dashed = true }) {
    const outer = this.box({
      x,
      y: y + 8,
      w,
      h: h - 8,
      value: '',
      fill,
      stroke,
      strokeWidth: 1.4,
      dashed,
      arcSize: 6,
    });
    this.box({
      x: x + 12,
      y: y - 4,
      w: tabW,
      h: 26,
      value: `<b>${title}</b>`,
      fill: stroke,
      stroke,
      strokeWidth: 1,
      fontColor: '#FFFFFF',
      fontSize: 11,
      align: 'left',
      verticalAlign: 'middle',
      spacingLeft: 32,
      spacingTop: 0,
      arcSize: 16,
    });
    this.icon({
      x: x + 20,
      y: y + 1,
      w: 16,
      h: 16,
      dataUri: outlineIconUri(icon, '#FFFFFF', 2.2),
    });
    return outer;
  }

  /**
   * Clean component card: AWS/Azure icon tile on left + bold title + 1-2 short lines.
   */
  iconCard({
    x,
    y,
    w,
    h,
    icon,
    tileBg = PALETTE.compute,
    title,
    lines = [],
    fill = '#FFFFFF',
    stroke = '#94A3B8',
    strokeWidth = 1.4,
    dashed = false,
    fontSize = 11.2,
    tileSize = 38,
  }) {
    const id = this.box({
      x,
      y,
      w,
      h,
      value: '',
      fill,
      stroke,
      strokeWidth,
      dashed,
      arcSize: 10,
    });
    this.icon({
      x: x + 12,
      y: y + Math.round((h - tileSize) / 2),
      w: tileSize,
      h: tileSize,
      dataUri: awsTileUri(icon, tileBg),
    });
    const textHtml = [`<b>${title}</b>`, ...lines.map((l) => `<span class="muted">${l}</span>`)].join('<br/>');
    this.box({
      x: x + 12 + tileSize + 8,
      y: y + 4,
      w: w - (12 + tileSize + 14),
      h: h - 8,
      value: textHtml,
      fill: 'none',
      stroke: 'none',
      align: 'left',
      verticalAlign: 'middle',
      fontSize,
      spacingLeft: 2,
      spacingRight: 2,
      spacingTop: 0,
    });
    return id;
  }

  /**
   * ISO 5807 Predefined Process box (double side bars) + icon tile + concise label.
   */
  processCard({ x, y, w, h, icon, tileBg = PALETTE.compute, title, lines = [], fill = '#FFFFFF', stroke = PALETTE.navy }) {
    const id = this.box({
      x,
      y,
      w,
      h,
      value: '',
      fill,
      stroke,
      strokeWidth: 1.5,
      shape: 'process',
      rounded: false,
      extraStyle: 'size=10',
    });
    const tileSize = 34;
    this.icon({
      x: x + 18,
      y: y + Math.round((h - tileSize) / 2),
      w: tileSize,
      h: tileSize,
      dataUri: awsTileUri(icon, tileBg),
    });
    const textHtml = [`<b>${title}</b>`, ...lines.map((l) => `<span class="muted">${l}</span>`)].join('<br/>');
    this.box({
      x: x + 18 + tileSize + 8,
      y: y + 4,
      w: w - (36 + tileSize + 8),
      h: h - 8,
      value: textHtml,
      fill: 'none',
      stroke: 'none',
      align: 'left',
      verticalAlign: 'middle',
      fontSize: 11,
      spacingLeft: 2,
      spacingRight: 2,
      spacingTop: 0,
    });
    return id;
  }

  /**
   * Database Cylinder with top cap + Teal database icon tile.
   */
  dbCylinder({ x, y, w, h, title, lines = [], fill = '#F0FDFA', stroke = PALETTE.data, tileBg = PALETTE.data }) {
    const id = this.box({
      x,
      y,
      w,
      h,
      value: '',
      fill,
      stroke,
      strokeWidth: 1.5,
      shape: 'cylinder3',
      extraStyle: 'capFill=#DDF3EE',
    });
    const tileSize = 34;
    this.icon({
      x: x + 14,
      y: y + 18 + Math.round((h - 18 - tileSize) / 2),
      w: tileSize,
      h: tileSize,
      dataUri: awsTileUri('database', tileBg),
    });
    const textHtml = [`<b>${title}</b>`, ...lines.map((l) => `<span class="muted">${l}</span>`)].join('<br/>');
    this.box({
      x: x + 14 + tileSize + 8,
      y: y + 18,
      w: w - (14 + tileSize + 18),
      h: h - 22,
      value: textHtml,
      fill: 'none',
      stroke: 'none',
      align: 'left',
      verticalAlign: 'middle',
      fontSize: 10.8,
      spacingLeft: 2,
      spacingRight: 2,
      spacingTop: 0,
    });
    return id;
  }

  /**
   * Horizontal Cylinder / Queue Drum (Redis Streams / Message Queue).
   */
  streamDrum({ x, y, w, h, title, lines = [], icon = 'zap', fill = '#F0FDFA', stroke = PALETTE.data }) {
    const id = this.box({
      x,
      y,
      w,
      h,
      value: '',
      fill,
      stroke,
      strokeWidth: 1.5,
      shape: 'mxgraph.flowchart.direct_data',
      extraStyle: 'capFill=#DDF3EE',
    });
    const tileSize = 34;
    this.icon({
      x: x + 18,
      y: y + Math.round((h - tileSize) / 2),
      w: tileSize,
      h: tileSize,
      dataUri: awsTileUri(icon, stroke),
    });
    const textHtml = [`<b>${title}</b>`, ...lines.map((l) => `<span class="muted">${l}</span>`)].join('<br/>');
    this.box({
      x: x + 18 + tileSize + 8,
      y: y + 4,
      w: w - (38 + tileSize + 8),
      h: h - 8,
      value: textHtml,
      fill: 'none',
      stroke: 'none',
      align: 'left',
      verticalAlign: 'middle',
      fontSize: 10.8,
      spacingLeft: 2,
      spacingRight: 2,
      spacingTop: 0,
    });
    return id;
  }

  /**
   * ISO Decision Diamond.
   */
  diamond({ x, y, w, h, label, fill = '#FFFBEB', stroke = PALETTE.security, fontColor = '#78350F', fontSize = 10.5 }) {
    return this.box({
      x,
      y,
      w,
      h,
      value: `<b>${label}</b>`,
      fill,
      stroke,
      strokeWidth: 1.5,
      shape: 'rhombus',
      rounded: false,
      fontColor,
      fontSize,
      spacingLeft: 14,
      spacingRight: 14,
    });
  }

  stepCircle({ cx, cy, num, fill = PALETTE.navy }) {
    return this.box({
      x: cx - 10,
      y: cy - 10,
      w: 20,
      h: 20,
      value: `<b>${num}</b>`,
      fill,
      stroke: '#FFFFFF',
      strokeWidth: 1.5,
      shape: 'ellipse',
      fontColor: '#FFFFFF',
      fontSize: 10,
      spacingLeft: 0,
      spacingRight: 0,
      spacingTop: 0,
    });
  }

  /**
   * Clean bottom Legend Bar with icon chips and shape explanations.
   */
  legendBar({ y, items }) {
    const barW = this.width - 64;
    this.box({
      x: 32,
      y,
      w: barW,
      h: 46,
      value: '',
      fill: '#F8FAFC',
      stroke: '#CBD5E1',
      strokeWidth: 1.1,
      arcSize: 8,
    });
    const labelX = 48;
    this.box({
      x: labelX,
      y: y + 10,
      w: 84,
      h: 26,
      value: '<b>CHÚ GIẢI:</b>',
      fill: 'none',
      stroke: 'none',
      fontColor: '#334155',
      fontSize: 10.5,
      align: 'left',
      spacingLeft: 0,
      spacingTop: 0,
    });
    const availW = barW - 104;
    const stepW = Math.floor(availW / items.length);
    items.forEach((it, idx) => {
      const ix = 134 + idx * stepW;
      const iy = y + 12;
      if (it.kind === 'tile') {
        this.icon({ x: ix, y: iy, w: 22, h: 22, dataUri: awsTileUri(it.icon, it.color) });
      } else if (it.kind === 'dot') {
        this.box({ x: ix + 2, y: iy + 2, w: 18, h: 18, value: '', fill: it.color || PALETTE.navy, stroke: it.color || PALETTE.navy, shape: 'ellipse' });
      } else if (it.kind === 'stateBox') {
        this.box({ x: ix, y: iy + 2, w: 24, h: 18, value: '', fill: it.fill || '#FFFFFF', stroke: it.color || PALETTE.compute, strokeWidth: 1.4, arcSize: 20 });
      } else if (it.kind === 'cylinder') {
        this.box({ x: ix, y: iy + 1, w: 22, h: 20, value: '', fill: '#F0FDFA', stroke: PALETTE.data, strokeWidth: 1.3, shape: 'cylinder3', extraStyle: 'capFill=#DDF3EE' });
      } else if (it.kind === 'drum') {
        this.box({ x: ix, y: iy + 2, w: 26, h: 18, value: '', fill: '#F0FDFA', stroke: PALETTE.data, strokeWidth: 1.3, shape: 'mxgraph.flowchart.direct_data', extraStyle: 'capFill=#DDF3EE' });
      } else if (it.kind === 'diamond') {
        this.box({ x: ix, y: iy + 1, w: 22, h: 20, value: '', fill: '#FFFBEB', stroke: PALETTE.security, strokeWidth: 1.3, shape: 'rhombus', rounded: false });
      } else if (it.kind === 'process') {
        this.box({ x: ix, y: iy + 2, w: 24, h: 18, value: '', fill: '#FFFFFF', stroke: PALETTE.navy, strokeWidth: 1.3, shape: 'process', rounded: false, extraStyle: 'size=5' });
      } else if (it.kind === 'line') {
        const a = this.box({ x: ix, y: iy + 10, w: 2, h: 2, value: '', fill: 'none', stroke: 'none' });
        const b = this.box({ x: ix + 24, y: iy + 10, w: 2, h: 2, value: '', fill: 'none', stroke: 'none' });
        this.edge({
          source: a,
          target: b,
          stroke: it.color,
          dashed: !!it.dashed,
          startArrow: it.startArrow || '',
          startFill: it.startFill !== undefined ? it.startFill : 1,
          endArrow: it.endArrow || 'classic',
          exitX: 1,
          exitY: 0.5,
          entryX: 0,
          entryY: 0.5,
        });
      }
      this.box({
        x: ix + 28,
        y: y + 8,
        w: stepW - 32,
        h: 30,
        value: it.label,
        fill: 'none',
        stroke: 'none',
        fontSize: 10.2,
        fontColor: '#334155',
        align: 'left',
        spacingLeft: 2,
        spacingTop: 0,
      });
    });
  }

  /**
   * UML 2.5 Class Box (Header | Attributes | optional Methods).
   */
  umlClass({ x, y, w, name, attrs, methods = [], headerFill = '#EEF2F7', stroke = PALETTE.navy }) {
    const headerH = 28;
    const lineH = 15;
    const attrH = Math.max(26, attrs.length * lineH + 10);
    const methH = methods.length ? methods.length * lineH + 10 : 0;
    const totalH = headerH + attrH + methH;

    const id = this.box({
      x,
      y,
      w,
      h: totalH,
      value: '',
      fill: '#FFFFFF',
      stroke,
      strokeWidth: 1.5,
      arcSize: 4,
    });
    this.box({
      x,
      y,
      w,
      h: headerH,
      value: `<b>${name}</b>`,
      fill: headerFill,
      stroke,
      strokeWidth: 1.4,
      fontColor: '#0F172A',
      fontSize: 11.2,
      arcSize: 4,
      spacingTop: 0,
    });
    this.box({
      x,
      y: y + headerH,
      w,
      h: attrH,
      value: attrs.map((a) => `+ ${a}`).join('<br/>'),
      fill: 'none',
      stroke: 'none',
      fontColor: '#1E293B',
      fontSize: 10.2,
      align: 'left',
      verticalAlign: 'top',
      spacingTop: 5,
      spacingLeft: 10,
      spacingRight: 8,
    });
    if (methods.length) {
      this.box({
        x,
        y: y + headerH + attrH,
        w,
        h: methH,
        value: methods.map((m) => `+ ${m}`).join('<br/>'),
        fill: '#F8FAFC',
        stroke,
        strokeWidth: 1.1,
        fontColor: '#0F766E',
        fontSize: 10.2,
        align: 'left',
        verticalAlign: 'top',
        spacingTop: 5,
        spacingLeft: 10,
        spacingRight: 8,
        arcSize: 2,
      });
    }
    return { id, x, y, w, h: totalH };
  }

  mult(x, y, text) {
    return this.box({
      x: x - 14,
      y: y - 9,
      w: 28,
      h: 18,
      value: `<b>${text}</b>`,
      fill: '#FFFFFF',
      stroke: 'none',
      fontColor: '#475569',
      fontSize: 9.8,
      spacingLeft: 0,
      spacingRight: 0,
      spacingTop: 0,
    });
  }

  edge({
    source,
    target,
    value = '',
    stroke = '#334155',
    strokeWidth = 1.5,
    dashed = false,
    bidirectional = false,
    startArrow = '',
    startFill = 1,
    endArrow = 'classic',
    exitX = 0.5,
    exitY = 1,
    entryX = 0.5,
    entryY = 0,
    points = [],
    labelBg = '#FFFFFF',
    fontColor = '#1E293B',
    fontSize = 10.2,
    labelX,
    labelY,
    labelSeg,
    labelBold = false,
  }) {
    const id = this._id();
    let endStyle = 'endArrow=classic;endFill=1';
    if (endArrow === 'none') endStyle = 'endArrow=none;endFill=0';
    else if (endArrow === 'open') endStyle = 'endArrow=open;endFill=0';

    const parts = [
      'edgeStyle=orthogonalEdgeStyle',
      'rounded=1',
      'orthogonalLoop=1',
      'jettySize=auto',
      'html=1',
      'shadow=0',
      'fontFamily=DejaVu Sans',
      `fontSize=${fontSize}`,
      `fontColor=${fontColor}`,
      `strokeColor=${stroke}`,
      `strokeWidth=${strokeWidth}`,
      `labelBackgroundColor=${labelBg}`,
      `exitX=${exitX}`,
      `exitY=${exitY}`,
      'exitDx=0;exitDy=0',
      `entryX=${entryX}`,
      `entryY=${entryY}`,
      'entryDx=0;entryDy=0',
      endStyle,
    ];
    if (dashed) parts.push('dashed=1;dashPattern=6 4');
    if (bidirectional) parts.push('startArrow=classic;startFill=1');
    else if (startArrow) parts.push(`startArrow=${startArrow};startFill=${startFill}`);
    if (labelX !== undefined) parts.push(`labelX=${labelX}`);
    if (labelY !== undefined) parts.push(`labelY=${labelY}`);
    if (labelSeg) parts.push(`labelSeg=${labelSeg}`);
    if (labelBold) parts.push('labelBold=1');

    this.cells.push({
      kind: 'edge',
      id,
      parent: '1',
      source,
      target,
      value,
      style: parts.join(';') + ';',
      points,
    });
    return id;
  }

  toXml() {
    const cellXml = this.cells
      .map((c) => {
        if (c.kind === 'vertex') {
          return `        <mxCell id="${c.id}" value="${xmlEsc(c.value)}" style="${xmlEsc(c.style)}" vertex="1" parent="${c.parent}">
          <mxGeometry x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" as="geometry"/>
        </mxCell>`;
        }
        const pts =
          c.points && c.points.length
            ? `\n            <Array as="points">\n${c.points.map((p) => `              <mxPoint x="${p[0]}" y="${p[1]}"/>`).join('\n')}\n            </Array>`
            : '';
        return `        <mxCell id="${c.id}" value="${xmlEsc(c.value)}" style="${xmlEsc(c.style)}" edge="1" parent="${c.parent}" source="${c.source}" target="${c.target}">
          <mxGeometry relative="1" as="geometry">${pts ? pts + '\n          ' : ''}</mxGeometry>
        </mxCell>`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" agent="Plumora-Thesis-Builder" version="24.7.0">
  <diagram id="${xmlEsc(this.name)}" name="${xmlEsc(this.name)}">
    <mxGraphModel dx="1500" dy="960" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${this.width}" pageHeight="${this.height}" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
${cellXml}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
  }
}

// -----------------------------------------------------------------------------
// 1. Hình 2.22: High-Level Architecture (C4 Container + Architectural Icon Pack)
// -----------------------------------------------------------------------------
function buildFig222() {
  const d = new DrawioBuilder('HLD_Architecture_C4_Container', 1540, 956);
  d.titleBanner('HIGH-LEVEL ARCHITECTURE — 4 MICROSERVICES (C4 CONTAINER DIAGRAM)');

  // Tier 1: Client & Edge (x=32..1508)
  d.leftTier({ x: 32, y: 68, w: 1476, h: 144, title: 'Tầng 1<br/>Trình diễn & Biên', icon: 'globe', stroke: PALETTE.navy, tabFill: '#EFF4FA', iconColor: PALETTE.navy });

  const learnSpa = d.iconCard({ x: 196, y: 82, w: 280, h: 52, icon: 'users', tileBg: PALETTE.actor, title: 'Cổng Học viên (Learn SPA)', lines: ['React 19 • TS • Tailwind'] });
  const boSpa = d.iconCard({ x: 196, y: 146, w: 280, h: 52, icon: 'user-cog', tileBg: PALETTE.actor, title: 'Cổng Back-Office (CMS)', lines: ['Expert & Admin AI Ops'] });
  const nginx = d.iconCard({ x: 590, y: 102, w: 286, h: 74, icon: 'globe', tileBg: PALETTE.compute, title: 'Nginx Non-Root (:3000)', lines: ['Static SPA & Reverse Proxy'], fill: '#F8FAFC', stroke: PALETTE.compute });
  const gw = d.iconCard({ x: 1030, y: 102, w: 326, h: 74, icon: 'network', tileBg: PALETTE.compute, title: 'API Gateway FastAPI (:8000)', lines: ['Định tuyến /api/v2/* • RBAC'], fill: '#EFF6FF', stroke: PALETTE.compute });

  d.edge({ source: learnSpa, target: nginx, value: 'HTTPS', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.35, points: [[534, 108], [534, 128]] });
  d.edge({ source: boSpa, target: nginx, value: 'HTTPS', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.72, points: [[534, 172], [534, 155]] });
  d.edge({ source: nginx, target: gw, value: '/api/v2/*', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5 });

  // Tier 2: 4 Microservices (4 columns with 66px gutters!)
  d.leftTier({ x: 32, y: 282, w: 1476, h: 138, title: 'Tầng 2<br/>4 Microservices', icon: 'server', stroke: PALETTE.compute, tabFill: '#EFF6FF', iconColor: PALETTE.compute });

  const sAuth = d.iconCard({ x: 196, y: 300, w: 268, h: 102, icon: 'key-round', tileBg: PALETTE.compute, title: 'user-auth-service :8001', lines: ['Argon2id • OAuth 2.0', 'JWT & Thu hồi phiên'], stroke: PALETTE.compute });
  const sCont = d.iconCard({ x: 530, y: 300, w: 268, h: 102, icon: 'book-open', tileBg: PALETTE.compute, title: 'content-kg-service :8002', lines: ['DAG 33 KN • Playbook', 'Rubric • AI Copilot'], stroke: PALETTE.compute });
  const sAssess = d.iconCard({ x: 864, y: 300, w: 268, h: 102, icon: 'clipboard-check', tileBg: PALETTE.compute, title: 'assessment-grader :8003', lines: ['Placement ≤ 50% • 5-Depth', 'Sandbox • Ebbinghaus'], stroke: PALETTE.compute });
  const sRec = d.iconCard({ x: 1198, y: 300, w: 268, h: 102, icon: 'brain-circuit', tileBg: PALETTE.ai, title: 'recommendation-ai :8004', lines: ['GNN-PPO (NumPy thuần)', 'Masking • ZPD • Online RL'], fill: '#F5F3FF', stroke: PALETTE.ai });

  // Gateway fan-out cleanly inside y=224..282 corridor
  d.edge({ source: gw, target: sAuth, value: '/auth, /users', exitX: 0.2, exitY: 1, entryX: 0.5, entryY: 0, points: [[1095, 224], [330, 224]], labelX: 330, labelY: 254, stroke: PALETTE.compute });
  d.edge({ source: gw, target: sCont, value: '/domains, /expert', exitX: 0.4, exitY: 1, entryX: 0.5, entryY: 0, points: [[1160, 236], [664, 236]], labelX: 664, labelY: 254, stroke: PALETTE.compute });
  d.edge({ source: gw, target: sAssess, value: '/assessments, /sandbox', exitX: 0.62, exitY: 1, entryX: 0.5, entryY: 0, points: [[1232, 248], [998, 248]], labelX: 998, labelY: 254, stroke: PALETTE.compute });
  d.edge({ source: gw, target: sRec, value: '/recommendations, /rl', exitX: 0.85, exitY: 1, entryX: 0.5, entryY: 0, points: [[1307, 224], [1332, 224]], labelX: 1332, labelY: 254, stroke: PALETTE.ai });

  // Horizontal internal HTTP links cleanly inside 66px gutters
  d.edge({ source: sRec, target: sAssess, value: 'Internal<br/>HTTP', exitX: 0, exitY: 0.5, entryX: 1, entryY: 0.5, dashed: true, stroke: '#475569' });
  d.edge({ source: sAssess, target: sCont, value: 'Internal<br/>HTTP', exitX: 0, exitY: 0.5, entryX: 1, entryY: 0.5, dashed: true, stroke: '#475569' });

  // Tier 3: Bus, Cache, Isolated Sandbox & External Services (clean channels for DB pipes at x=182, 496, 830, 1486!)
  d.leftTier({ x: 32, y: 504, w: 1476, h: 126, title: 'Tầng 3<br/>Bus & Cô lập', icon: 'zap', stroke: PALETTE.data, tabFill: '#F0FDFA', iconColor: PALETTE.data });

  const extOauth = d.iconCard({ x: 204, y: 526, w: 248, h: 82, icon: 'lock', tileBg: PALETTE.security, title: 'OAuth 2.0 Providers', lines: ['Google / GitHub Identity'], fill: '#FFFBEB', stroke: PALETTE.security });
  const redis = d.streamDrum({ x: 522, y: 526, w: 284, h: 82, title: 'Redis 7 Streams & Cache', lines: ['Outbox Bus • Features', 'Revoked JWT • KG Epoch'] });
  const sandbox = d.iconCard({ x: 862, y: 526, w: 266, h: 82, icon: 'terminal', tileBg: PALETTE.security, title: 'Isolated Code Sandbox', lines: ['No-Net • Read-Only FS', 'RAM ≤ 128MB • ≤ 3.000ms'], fill: '#FFFBEB', stroke: PALETTE.security });
  const llm = d.iconCard({ x: 1198, y: 526, w: 268, h: 82, icon: 'sparkles', tileBg: PALETTE.security, title: 'Shared LLM Gateway', lines: ['Grader ≤ 15s • Copilot ≤ 45s', 'Cache 24h • Circuit • Fallback'], fill: '#FFFBEB', stroke: PALETTE.security });

  // Service -> Tier 3 wires in y=402..526 corridor
  d.edge({ source: sAuth, target: extOauth, value: 'HTTPS', exitX: 0.48, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.security });
  d.edge({ source: sAuth, target: redis, value: 'Revoke JWT', exitX: 0.85, exitY: 1, entryX: 0.14, entryY: 0, points: [[424, 444], [562, 444]], labelX: 562, labelY: 492, stroke: PALETTE.data });
  d.edge({ source: sCont, target: redis, value: 'Outbox', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: sCont, target: llm, value: 'Copilot', exitX: 0.86, exitY: 1, entryX: 0.22, entryY: 0, dashed: true, points: [[760, 434], [1257, 434]], labelX: 1120, labelY: 434, stroke: PALETTE.security });
  d.edge({ source: sAssess, target: redis, value: 'Outbox', exitX: 0.18, exitY: 1, entryX: 0.82, entryY: 0, points: [[912, 466], [755, 466]], labelX: 766, labelY: 492, stroke: PALETTE.data });
  d.edge({ source: sAssess, target: sandbox, value: 'Subprocess', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.security });
  d.edge({ source: sAssess, target: llm, value: 'Rubric Grade', exitX: 0.86, exitY: 1, entryX: 0.52, entryY: 0, dashed: true, points: [[1094, 456], [1337, 456]], stroke: PALETTE.security });
  d.edge({ source: sRec, target: redis, value: 'Consume Streams & Cache', exitX: 0.18, exitY: 1, entryX: 0.94, entryY: 0, points: [[1246, 482], [789, 482]], labelX: 1015, labelY: 482, stroke: PALETTE.data });

  // Tier 4: PostgreSQL 16 (4 Isolated Schemas)
  d.leftTier({ x: 32, y: 696, w: 1476, h: 162, title: 'Tầng 4<br/>Dữ liệu (PG 16)', icon: 'database', stroke: PALETTE.data, tabFill: '#F0FDFA', iconColor: PALETTE.data });

  const db1 = d.dbCylinder({ x: 196, y: 716, w: 268, h: 124, title: 'Schema: auth_svc', lines: ['6 bảng • auth_svc_user', 'users, oauth, tokens'] });
  const db2 = d.dbCylinder({ x: 530, y: 716, w: 268, h: 124, title: 'Schema: content_svc', lines: ['8 bảng • content_svc_user', 'domains, rubrics, labs'] });
  const db3 = d.dbCylinder({ x: 864, y: 716, w: 268, h: 124, title: 'Schema: assess_svc', lines: ['9 bảng • assess_svc_user', 'competency, attempts'] });
  const db4 = d.dbCylinder({ x: 1198, y: 716, w: 268, h: 124, title: 'Schema: rec_ai_svc', lines: ['8 bảng • rec_ai_svc_user', 'registry, logs, rl_buffer'] });

  // Clean isolated DB pipes passing strictly through vertical channels (182, 496, 830, 1486) -> ZERO crossings!
  d.edge({ source: sAuth, target: db1, value: 'SQL (auth)', exitX: 0, exitY: 0.8, entryX: 0.22, entryY: 0, points: [[182, 382], [182, 666], [255, 666]], labelX: 222, labelY: 666, stroke: PALETTE.data });
  d.edge({ source: sCont, target: db2, value: 'SQL (content)', exitX: 0, exitY: 0.85, entryX: 0.22, entryY: 0, points: [[496, 387], [496, 666], [589, 666]], labelX: 548, labelY: 666, stroke: PALETTE.data });
  d.edge({ source: sAssess, target: db3, value: 'SQL (assess)', exitX: 0, exitY: 0.85, entryX: 0.22, entryY: 0, points: [[830, 387], [830, 666], [923, 666]], labelX: 882, labelY: 666, stroke: PALETTE.data });
  d.edge({ source: sRec, target: db4, value: 'SQL (rec_ai)', exitX: 1, exitY: 0.8, entryX: 0.86, entryY: 0, points: [[1486, 382], [1486, 666], [1428, 666]], labelX: 1435, labelY: 666, stroke: PALETTE.data });

  d.legendBar({
    y: 884,
    items: [
      { kind: 'line', color: PALETTE.compute, label: 'Đồng bộ HTTPS / Gateway' },
      { kind: 'line', color: '#475569', dashed: true, label: 'HTTP Nội bộ / LLM Fallback' },
      { kind: 'line', color: PALETTE.data, label: 'SQL Schema Cô lập / Streams' },
      { kind: 'cylinder', label: 'CSDL PostgreSQL 16' },
      { kind: 'drum', label: 'Redis 7 Streams & Cache' },
      { kind: 'tile', icon: 'terminal', color: PALETTE.security, label: 'Ngoài / Sandbox Cô lập' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_22_hld_architecture.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 2. Hình 2.23: High-Level Data Flow (ISO Flowchart + DFD + Numbered Badges)
// -----------------------------------------------------------------------------
function buildFig223() {
  const d = new DrawioBuilder('HLD_High_Level_Data_Flow', 1520, 890);
  d.titleBanner('HIGH-LEVEL DATA FLOW — ONLINE LEARNING/RL & AUTHORING/KG SYNC');

  // Loop 1: Online Learning, Assessment & RL Loop
  d.zone({
    x: 32,
    y: 68,
    w: 1456,
    h: 416,
    title: 'Luồng 1: Vòng lặp Học tập, Đánh giá & Khuyến nghị GNN-PPO',
    icon: 'workflow',
    stroke: PALETTE.navy,
    tabW: 455,
  });

  const lLearner = d.iconCard({ x: 60, y: 158, w: 210, h: 78, icon: 'users', tileBg: PALETTE.actor, title: 'Học viên (Learn SPA)', lines: ['Làm bài / Viết mã nguồn', 'Nhận lộ trình từ Plumi'], stroke: PALETTE.actor });
  const lAssess = d.processCard({ x: 344, y: 158, w: 246, h: 78, icon: 'clipboard-check', tileBg: PALETTE.compute, title: 'Đánh giá & Chấm điểm', lines: ['Quick Check, Rubric,', 'Code Sandbox Cô lập'] });
  const lDec = d.diamond({ x: 660, y: 152, w: 168, h: 90, label: 'Bài đạt &<br/>Hợp lệ?' });
  const lRec = d.processCard({ x: 1004, y: 156, w: 300, h: 82, icon: 'brain-circuit', tileBg: PALETTE.ai, title: 'Suy luận GNN-PPO', lines: ['NumpyGnnPredictor +', 'Action Masking & ZPD'], fill: '#F5F3FF', stroke: PALETTE.ai });

  const lAssessDb = d.dbCylinder({ x: 332, y: 334, w: 270, h: 114, title: 'assess_svc DB', lines: ['competency & Ebbinghaus', 'outbox_events (ACID)'] });
  const lStreams = d.streamDrum({ x: 684, y: 340, w: 278, h: 102, title: 'Redis 7 Streams & Cache', lines: ['Feature Vector 14-dim', 'Event Bus & consumed'] });
  const lRecDb = d.dbCylinder({ x: 1036, y: 334, w: 268, h: 114, title: 'rec_ai_svc DB', lines: ['rl_experience_buffer', 'logs & model_registry'] });

  d.edge({ source: lLearner, target: lAssess, value: '1. Bài làm / Mã', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: lAssess, target: lDec, value: 'Chấm', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: lDec, target: lAssessDb, value: '2. Commit 3 pha + Outbox', exitX: 0.5, exitY: 1, entryX: 0.72, entryY: 0, points: [[744, 286], [526, 286]], labelX: 622, labelY: 286, stroke: PALETTE.data });
  d.edge({ source: lAssessDb, target: lStreams, value: '3. Outbox<br/>Relay', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: lStreams, target: lRec, value: '4. Đọc State 14-dim', exitX: 0.55, exitY: 0, entryX: 0, entryY: 0.5, points: [[837, 197]], labelX: 896, labelY: 197, stroke: PALETTE.ai });
  d.edge({ source: lStreams, target: lRecDb, value: '5. Ghi<br/>Buffer', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: lRecDb, target: lRec, value: 'Nạp trọng số / Online RL', exitX: 0.5, exitY: 0, entryX: 0.55, entryY: 1, dashed: true, stroke: PALETTE.ai });
  // Feedback return arrow strictly at y=116 BELOW Zone Tab!
  d.edge({ source: lRec, target: lLearner, value: '6. Khuyến nghị bước học tối ưu + Giải thích sư phạm', exitX: 0.5, exitY: 0, entryX: 0.5, entryY: 0, points: [[1154, 114], [165, 114]], stroke: PALETTE.ai, labelBold: true });

  // Loop 2: Authoring & KG Sync Loop
  d.zone({
    x: 32,
    y: 508,
    w: 1456,
    h: 298,
    title: 'Luồng 2: Biên soạn Học liệu & Đồng bộ Phiên bản Đồ thị Tri thức',
    icon: 'book-open',
    stroke: PALETTE.data,
    tabW: 485,
  });

  const cExp = d.iconCard({ x: 60, y: 562, w: 218, h: 78, icon: 'user-cog', tileBg: PALETTE.actor, title: 'Chuyên gia / Admin', lines: ['Back-Office 2-Space CMS'], stroke: PALETTE.actor });
  const cCopilot = d.iconCard({ x: 60, y: 698, w: 218, h: 72, icon: 'sparkles', tileBg: PALETTE.security, title: 'AI Authoring Copilot', lines: ['Sinh nháp (LLM / Fallback)'], fill: '#FFFBEB', stroke: PALETTE.security });
  const cDag = d.diamond({ x: 344, y: 556, w: 168, h: 90, label: 'DAG không<br/>chu trình?' });
  const cCont = d.processCard({ x: 584, y: 562, w: 240, h: 78, icon: 'book-open', tileBg: PALETTE.compute, title: 'Xuất bản & Phiên bản', lines: ['Kahn Check • Dry-Run'] });
  const cDb = d.dbCylinder({ x: 896, y: 550, w: 230, h: 108, title: 'content_svc DB', lines: ['graph_v • rubrics', 'outbox_events'] });
  const cSync = d.streamDrum({ x: 1196, y: 560, w: 230, h: 86, title: 'Đồng bộ KG Epoch', lines: ['Xóa cache đồ thị cũ', 'Gắn (graph_v, content_v)'], icon: 'refresh-cw' });

  d.edge({ source: cExp, target: cCopilot, value: 'Nháp AI', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, bidirectional: true, stroke: PALETTE.security });
  d.edge({ source: cExp, target: cDag, value: '1. Lưu DAG', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: cDag, target: cCont, value: 'Hợp lệ', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: cCont, target: cDb, value: '2. Commit', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: cDb, target: cSync, value: '3. Streams', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({
    source: cSync,
    target: lRec,
    value: '4. Cập nhật đồ thị<br/>& Online RL',
    exitX: 1,
    exitY: 0.5,
    entryX: 1,
    entryY: 0.5,
    dashed: true,
    stroke: PALETTE.ai,
    points: [[1458, 603], [1458, 197]],
    labelX: 1412,
    labelY: 486,
  });

  // Numbered badges for effortless visual scan
  d.stepCircle({ cx: 304, cy: 170, num: '1', fill: PALETTE.compute });
  d.stepCircle({ cx: 622, cy: 266, num: '2', fill: PALETTE.data });
  d.stepCircle({ cx: 642, cy: 364, num: '3', fill: PALETTE.data });
  d.stepCircle({ cx: 896, cy: 170, num: '4', fill: PALETTE.ai });
  d.stepCircle({ cx: 998, cy: 364, num: '5', fill: PALETTE.data });
  d.stepCircle({ cx: 660, cy: 94, num: '6', fill: PALETTE.ai });

  d.legendBar({
    y: 824,
    items: [
      { kind: 'process', label: 'Tiến trình Xử lý (ISO)' },
      { kind: 'diamond', label: 'Điều kiện Rẽ nhánh (ISO)' },
      { kind: 'cylinder', label: 'CSDL PostgreSQL' },
      { kind: 'drum', label: 'Hàng đợi / Redis Streams' },
      { kind: 'line', color: PALETTE.ai, dashed: true, label: 'Đồng bộ Model / KG Epoch' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_23_hld_data_flow.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 3. Hình 2.24: Security Boundary & Sandbox Isolation
// -----------------------------------------------------------------------------
function buildFig224() {
  const d = new DrawioBuilder('HLD_Security_Boundary_Sandbox', 1520, 850);
  d.titleBanner('SECURITY BOUNDARY & ISOLATED CODE SANDBOX ARCHITECTURE');

  // Zone 1 (Left)
  d.zone({ x: 32, y: 68, w: 404, h: 696, title: 'Vùng 1: Biên Công khai & Cổng vào', icon: 'shield-check', stroke: PALETTE.security, fill: '#FAFCFF', tabW: 320 });

  const z1User = d.iconCard({ x: 56, y: 112, w: 356, h: 74, icon: 'globe', tileBg: PALETTE.actor, title: 'Trình duyệt Người dùng', lines: ['Guest / Learner / Expert / Admin', 'Cookie HttpOnly + Role Portal'], stroke: PALETTE.actor });
  const z1Edge = d.iconCard({ x: 56, y: 224, w: 356, h: 80, icon: 'shield-check', tileBg: PALETTE.security, title: 'Nginx & API Gateway', lines: ['Chặn /api/v2/internal/* (403)', 'Kiểm tra đầu vào & Rate Limit'], fill: '#FFFBEB', stroke: PALETTE.security });
  const z1Dec = d.diamond({ x: 76, y: 340, w: 210, h: 92, label: 'JWT hợp lệ &<br/>Chưa thu hồi?' });
  const z1Rej = d.iconCard({ x: 304, y: 358, w: 114, h: 56, icon: 'shield-alert', tileBg: PALETTE.danger, title: '401 / 403', lines: ['Chặn ngay'], fill: '#FEF2F2', stroke: PALETTE.danger, tileSize: 28, fontSize: 10.2 });
  const z1Gate = d.iconCard({ x: 56, y: 472, w: 356, h: 86, icon: 'ban', tileBg: PALETTE.compute, title: 'Bất biến Truy cập Nghiệp vụ', lines: ['Cấm học vượt tiên quyết (< 0,75 → 403)', 'Ẩn đáp án Quick Check & Test ẩn Lab'], stroke: PALETTE.compute });
  const z1Guard = d.iconCard({ x: 56, y: 584, w: 356, h: 82, icon: 'lock', tileBg: PALETTE.actor, title: 'Chống Sửa lịch sử & Tự khóa', lines: ['Cấm xóa khái niệm đã xuất bản (409)', 'Chặn Admin tự hạ quyền (409)'], stroke: PALETTE.actor });

  d.edge({ source: z1User, target: z1Edge, value: 'HTTPS', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0 });
  d.edge({ source: z1Edge, target: z1Dec, value: 'Xác thực', exitX: 0.37, exitY: 1, entryX: 0.5, entryY: 0, points: [[187, 322], [181, 322]] });
  d.edge({ source: z1Dec, target: z1Rej, value: 'Không', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.danger });
  d.edge({ source: z1Dec, target: z1Gate, value: 'Hợp lệ', exitX: 0.5, exitY: 1, entryX: 0.35, entryY: 0, points: [[181, 452], [181, 452]], stroke: PALETTE.data });
  d.edge({ source: z1Gate, target: z1Guard, value: 'Kiểm tra', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, dashed: true });

  // Zone 2 (Top-Mid)
  d.zone({ x: 516, y: 68, w: 452, h: 374, title: 'Vùng 2: Mạng Dịch vụ Nội bộ (Service Mesh)', icon: 'lock', stroke: PALETTE.navy, fill: '#FAFCFF', tabW: 360 });
  const z2Auth = d.iconCard({ x: 540, y: 114, w: 404, h: 86, icon: 'fingerprint', tileBg: PALETTE.compute, title: 'Xác thực & Mật mã học', lines: ['Băm Argon2id • OAuth State Verify', 'Giao tiếp nội bộ X-Service-Token'], stroke: PALETTE.compute });
  const z2Model = d.iconCard({ x: 540, y: 222, w: 404, h: 86, icon: 'file-code-2', tileBg: PALETTE.ai, title: 'Toàn vẹn Mô hình & Xuất CSV', lines: ['Kiểm tra SHA-256 & Containment (.zip)', 'Trung hòa công thức CSV (=,+,-,@)'], stroke: PALETTE.ai });
  const z2Llm = d.iconCard({ x: 540, y: 330, w: 404, h: 86, icon: 'sparkles', tileBg: PALETTE.security, title: 'Cổng LLM & Bộ chấm Dự phòng', lines: ['Grader 15s / Copilot 45s • Circuit Redis • Quota', 'Chống spam & sao chép Rubric (422)'], fill: '#FFFBEB', stroke: PALETTE.security });

  // Zone 3 (Bottom-Mid)
  d.zone({ x: 516, y: 468, w: 452, h: 296, title: 'Vùng 3: Phòng Thực thi Mã Cô lập (Sandbox)', icon: 'terminal', stroke: '#B45309', fill: '#FFFDF7', tabW: 372 });
  const z3Main = d.iconCard({ x: 540, y: 514, w: 404, h: 78, icon: 'terminal', tileBg: PALETTE.security, title: 'Tiến trình Thực thi Cô lập', lines: ['Hỗ trợ Python • JavaScript • SQL', 'Tách /run (Chỉ đọc) khỏi /submit (ACID)'], fill: '#FFFFFF', stroke: '#B45309' });

  // 4 clean constraint chips inside Zone 3
  d.iconCard({ x: 540, y: 612, w: 196, h: 54, icon: 'ban', tileBg: PALETTE.danger, title: 'Không kết nối mạng', lines: ['network_mode: none'], tileSize: 28, fontSize: 10.2, stroke: '#FCA5A5' });
  d.iconCard({ x: 748, y: 612, w: 196, h: 54, icon: 'lock', tileBg: PALETTE.security, title: 'Tệp tin Chỉ đọc', lines: ['Read-Only Filesystem'], tileSize: 28, fontSize: 10.2, stroke: '#FCD34D' });
  d.iconCard({ x: 540, y: 678, w: 196, h: 54, icon: 'cpu', tileBg: PALETTE.navy, title: 'RAM ≤ 128 MB', lines: ['CPU ≤ 0,5 • ≤ 64 PID'], tileSize: 28, fontSize: 10.2, stroke: '#94A3B8' });
  d.iconCard({ x: 748, y: 678, w: 196, h: 54, icon: 'zap', tileBg: PALETTE.security, title: 'Timeout ≤ 3.000 ms', lines: ['Ngắt lặp vô hạn (408)'], tileSize: 28, fontSize: 10.2, stroke: '#FCD34D' });

  // Zone 4 (Right)
  d.zone({ x: 1052, y: 68, w: 436, h: 696, title: 'Vùng 4: Cô lập 4 Schema & 4 Role DB', icon: 'database', stroke: PALETTE.data, fill: '#F8FFFD', tabW: 345 });
  const z4R1 = d.iconCard({ x: 1076, y: 114, w: 388, h: 86, icon: 'database', tileBg: PALETTE.data, title: 'auth_svc_user → auth_svc', lines: ['Chỉ định danh, OAuth, Email Token'], stroke: PALETTE.data });
  const z4R2 = d.iconCard({ x: 1076, y: 222, w: 388, h: 86, icon: 'database', tileBg: PALETTE.data, title: 'content_svc_user → content_svc', lines: ['Chỉ đồ thị DAG, câu hỏi & Rubric'], stroke: PALETTE.data });
  const z4R3 = d.iconCard({ x: 1076, y: 330, w: 388, h: 86, icon: 'database', tileBg: PALETTE.data, title: 'assess_svc_user → assess_svc', lines: ['Chỉ tiến độ, bài làm & Ebbinghaus'], stroke: PALETTE.data });
  const z4R4 = d.iconCard({ x: 1076, y: 438, w: 388, h: 86, icon: 'database', tileBg: PALETTE.data, title: 'rec_ai_svc_user → rec_ai_svc', lines: ['Chỉ registry, logs & RL buffer'], stroke: PALETTE.data });
  d.streamDrum({ x: 1076, y: 564, w: 388, h: 100, title: 'Redis 7 (Phân vùng Key)', lines: ['revoked_user:* • cache:features:*', 'stream:plumora_events'] });

  // Clean Gutter Edges
  d.edge({ source: z1Edge, target: z2Auth, value: 'Token<br/>hợp lệ', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, points: [[476, 264], [476, 157]], stroke: PALETTE.compute });
  d.edge({ source: z1Gate, target: z3Main, value: 'Mở Lab<br/>(≥0,75 & T5)', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, points: [[476, 515], [476, 553]], stroke: PALETTE.security });
  d.edge({ source: z2Auth, target: z4R1, value: 'Đặc quyền<br/>tối thiểu', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: z2Model, target: z4R4, value: 'SHA-256<br/>hợp lệ', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, points: [[1010, 265], [1010, 481]], labelX: 1010, labelY: 432, stroke: PALETTE.ai });
  d.edge({ source: z2Llm, target: z4R3, value: 'Ghi điểm', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });

  d.legendBar({
    y: 786,
    items: [
      { kind: 'tile', icon: 'shield-check', color: PALETTE.security, label: 'Kiểm soát Biên / Sandbox' },
      { kind: 'diamond', label: 'Điểm quyết định JWT / RBAC' },
      { kind: 'tile', icon: 'shield-alert', color: PALETTE.danger, label: 'Từ chối / Chặn truy cập' },
      { kind: 'tile', icon: 'database', color: PALETTE.data, label: 'Phân quyền Role DB Tối thiểu' },
      { kind: 'drum', label: 'Redis 7 Keyspace Cô lập' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_24_hld_security_boundary.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 4. Hình 2.25: Deployment Diagram (Docker Compose + Bridge Bus Bar)
// -----------------------------------------------------------------------------
function buildFig225() {
  const d = new DrawioBuilder('HLD_Deployment_Docker_Compose', 1520, 890);
  d.titleBanner('DEPLOYMENT DIAGRAM — DOCKER COMPOSE & GCP PILOT (CADDY AUTO-HTTPS)');

  // Outer Host Frame with clean tab
  d.zone({ x: 32, y: 66, w: 1456, h: 734, title: 'Docker Host (Local: 8 runtime + 1 init | GCP Pilot: 9 runtime gồm Caddy 2.8 + 1 init)', icon: 'container', stroke: PALETTE.navy, fill: '#FAFCFF', tabW: 650 });

  // Row 1: Client, Frontend, Gateway & Init Job
  const cUser = d.iconCard({ x: 64, y: 118, w: 256, h: 74, icon: 'laptop', tileBg: PALETTE.actor, title: 'Trình duyệt / Edge', lines: ['Local :3000 • GCP :443', 'Caddy 2.8 Auto-HTTPS'], stroke: PALETTE.actor });
  const cFe = d.iconCard({ x: 396, y: 118, w: 288, h: 74, icon: 'globe', tileBg: PALETTE.compute, title: 'Container: frontend', lines: ['nginx:alpine (Non-Root)', 'Cổng 3000 → SPA Build'], stroke: PALETTE.compute });
  const cGw = d.iconCard({ x: 760, y: 118, w: 300, h: 74, icon: 'network', tileBg: PALETTE.compute, title: 'Container: api-gateway', lines: ['Uvicorn FastAPI (:8000)', 'HTTP Healthcheck OK'], fill: '#EFF6FF', stroke: PALETTE.compute });
  const cInit = d.iconCard({ x: 1140, y: 118, w: 294, h: 74, icon: 'play', tileBg: PALETTE.security, title: 'Init: db-migrate-seed', lines: ['alembic upgrade head', 'Seed 33 khái niệm (1 lần)'], fill: '#FFFBEB', stroke: PALETTE.security, dashed: true });

  d.edge({ source: cUser, target: cFe, value: ':3000', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5 });
  d.edge({ source: cFe, target: cGw, value: '/api/*', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5 });

  // Row 2: 4 Microservice Containers
  const cS1 = d.iconCard({ x: 64, y: 266, w: 300, h: 86, icon: 'key-round', tileBg: PALETTE.compute, title: 'user-auth-service', lines: ['Uvicorn :8001 • /health', 'MICROSERVICE_MODE=true'], stroke: PALETTE.compute });
  const cS2 = d.iconCard({ x: 400, y: 266, w: 300, h: 86, icon: 'book-open', tileBg: PALETTE.compute, title: 'content-kg-service', lines: ['Uvicorn :8002 • /health', 'Mount /app/rl (Read-Only)'], stroke: PALETTE.compute });
  const cS3 = d.iconCard({ x: 736, y: 266, w: 312, h: 86, icon: 'clipboard-check', tileBg: PALETTE.compute, title: 'assessment-grader', lines: ['Uvicorn :8003 • /health', 'Isolated Sandbox Worker'], stroke: PALETTE.compute });
  const cS4 = d.iconCard({ x: 1084, y: 266, w: 314, h: 86, icon: 'brain-circuit', tileBg: PALETTE.ai, title: 'recommendation-ai', lines: ['Uvicorn :8004 • /health', 'NumPy GNN-PPO Serving'], fill: '#F5F3FF', stroke: PALETTE.ai });

  d.edge({ source: cGw, target: cS1, value: ':8001', exitX: 0.16, exitY: 1, entryX: 0.5, entryY: 0, points: [[808, 224], [214, 224]], labelX: 214, labelY: 244, stroke: PALETTE.compute });
  d.edge({ source: cGw, target: cS2, value: ':8002', exitX: 0.38, exitY: 1, entryX: 0.5, entryY: 0, points: [[874, 234], [550, 234]], labelX: 550, labelY: 244, stroke: PALETTE.compute });
  d.edge({ source: cGw, target: cS3, value: ':8003', exitX: 0.62, exitY: 1, entryX: 0.5, entryY: 0, points: [[946, 234], [892, 234]], labelX: 892, labelY: 244, stroke: PALETTE.compute });
  d.edge({ source: cGw, target: cS4, value: ':8004', exitX: 0.86, exitY: 1, entryX: 0.5, entryY: 0, points: [[1018, 224], [1241, 224]], labelX: 1241, labelY: 244, stroke: PALETTE.ai });

  // Clean Internal Docker Bridge Bus Bar (eliminates 8-wire spaghetti!)
  const busBar = d.box({
    x: 64,
    y: 414,
    w: 1334,
    h: 32,
    value: '<b>Docker Bridge Network Bus — plumora-compose-network (Cô lập dịch vụ & định tuyến DNS nội bộ)</b>',
    fill: '#EEF2F7',
    stroke: PALETTE.navy,
    strokeWidth: 1.4,
    fontColor: PALETTE.navy,
    fontSize: 11,
    arcSize: 12,
  });

  // Short crisp vertical connections from all 4 services into the Bus Bar
  d.edge({ source: cS1, target: busBar, value: 'auth_svc_user', exitX: 0.5, exitY: 1, entryX: 0.112, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: cS2, target: busBar, value: 'content_svc_user', exitX: 0.5, exitY: 1, entryX: 0.364, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: cS3, target: busBar, value: 'assess_svc_user', exitX: 0.5, exitY: 1, entryX: 0.62, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: cS4, target: busBar, value: 'rec_ai_svc_user', exitX: 0.5, exitY: 1, entryX: 0.882, entryY: 0, stroke: PALETTE.data });

  // Row 3: Backing DB & Redis Containers
  const cPg = d.dbCylinder({ x: 144, y: 504, w: 500, h: 112, title: 'Container: postgres (postgres:16-alpine)', lines: ['127.0.0.1:5432 • Healthcheck: pg_isready', '4 Schema Cô lập (auth, content, assess, rec_ai)'] });
  const cRedis = d.streamDrum({ x: 740, y: 510, w: 480, h: 100, title: 'Container: redis (redis:7-alpine)', lines: ['127.0.0.1:6379 • Healthcheck: redis-cli ping', 'Streams Outbox • Feature Cache • JWT Revoke'] });

  d.edge({ source: busBar, target: cPg, value: 'PostgreSQL Protocol (:5432)', exitX: 0.247, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: busBar, target: cRedis, value: 'RESP3 (:6379)', exitX: 0.686, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });

  // Row 4: 3 Named Persistent Volumes
  const v1 = d.iconCard({ x: 184, y: 684, w: 420, h: 80, icon: 'hard-drive', tileBg: PALETTE.data, title: 'Volume: plumora_pgdata', lines: ['/var/lib/postgresql/data (Bền vững)'], stroke: PALETTE.data, dashed: true });
  const v2 = d.iconCard({ x: 660, y: 684, w: 350, h: 80, icon: 'hard-drive', tileBg: PALETTE.data, title: 'Volume: plumora_redisdata', lines: ['/data (AOF / RDB Snapshot)'], stroke: PALETTE.data, dashed: true });
  const v3 = d.iconCard({ x: 1066, y: 684, w: 380, h: 80, icon: 'hard-drive', tileBg: PALETTE.ai, title: 'Volume: plumora_rl_candidates', lines: ['/app/rl/artifacts/candidates (R/W)'], fill: '#F5F3FF', stroke: PALETTE.ai, dashed: true });

  d.edge({ source: cPg, target: v1, value: 'Mount R/W', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: cRedis, target: v2, value: 'Mount R/W', exitX: 0.2, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  // Clean right-rail mount for recommendation-ai -> plumora_rl_candidates
  d.edge({ source: cS4, target: v3, value: 'Mount<br/>R/W', exitX: 1, exitY: 0.5, entryX: 0.5, entryY: 0, points: [[1442, 309], [1442, 650], [1256, 650]], labelX: 1442, labelY: 500, stroke: PALETTE.ai });

  d.legendBar({
    y: 824,
    items: [
      { kind: 'tile', icon: 'box', color: PALETTE.compute, label: 'Container Dịch vụ FastAPI / Nginx' },
      { kind: 'tile', icon: 'play', color: PALETTE.security, label: 'Container Khởi tạo (Init 1 lần)' },
      { kind: 'cylinder', label: 'PostgreSQL 16 (4 Schema)' },
      { kind: 'drum', label: 'Redis 7 Streams & Cache' },
      { kind: 'tile', icon: 'hard-drive', color: PALETTE.data, label: 'Named Persistent Volume' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_25_hld_deployment.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 5. Hình 2.26: LLD Clean Architecture, 3-Phase UoW & Transactional Outbox
// -----------------------------------------------------------------------------
function buildFig226() {
  const d = new DrawioBuilder('LLD_CleanArch_3PhaseUoW_Outbox', 1540, 874);
  d.titleBanner('CLEAN ARCHITECTURE, 3-PHASE UNIT OF WORK & TRANSACTIONAL OUTBOX');

  // Column A: Clean Architecture (x=32..480)
  d.zone({ x: 32, y: 68, w: 448, h: 722, title: 'A. Phân tầng Clean Architecture (4 lớp)', icon: 'layers', stroke: PALETTE.navy, tabW: 332 });

  const caRouter = d.iconCard({ x: 118, y: 122, w: 340, h: 96, icon: 'route', tileBg: PALETTE.compute, title: '1. Giao diện (Routers / Schemas)', lines: ['router_v2.py • schemas_v2.py', 'Kiểm tra Pydantic v2, RBAC, HTTP'], fill: '#EFF6FF', stroke: PALETTE.compute });
  const caApp = d.iconCard({ x: 118, y: 274, w: 340, h: 102, icon: 'workflow', tileBg: PALETTE.compute, title: '2. Ứng dụng (Services & UoW)', lines: ['Điều phối Use Case, 3-Phase UoW', 'Gọi giao diện trừu tượng (Ports)'], stroke: PALETTE.compute });
  const caDomain = d.iconCard({ x: 118, y: 432, w: 340, h: 110, icon: 'cpu', tileBg: PALETTE.data, title: '3. Miền Nghiệp vụ (Domain Core)', lines: ['DepthStateMachine • Ebbinghaus', 'Guardrail • Kahn DAG (Thuần Python)'], fill: '#F0FDFA', stroke: PALETTE.data });
  const caInfra = d.iconCard({ x: 118, y: 598, w: 340, h: 114, icon: 'database', tileBg: PALETTE.actor, title: '4. Hạ tầng (Adapters)', lines: ['SQLAlchemy Repos • Sandbox', 'LLM Gateway • Outbox • NumPy'], stroke: PALETTE.actor });

  d.edge({ source: caRouter, target: caApp, value: 'DTO đầu vào', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.compute });
  d.edge({ source: caApp, target: caDomain, value: 'Thực thi quy tắc', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({
    source: caInfra,
    target: caApp,
    value: 'DIP<br/>(Ports)',
    exitX: 0,
    exitY: 0.5,
    entryX: 0,
    entryY: 0.5,
    dashed: true,
    stroke: '#475569',
    points: [[72, 655], [72, 325]],
    labelX: 72,
    labelY: 488,
  });

  // Column B: 3-Phase Unit of Work (x=526..962)
  d.zone({ x: 526, y: 68, w: 436, h: 722, title: 'B. Mẫu Giao dịch 3 Pha (3-Phase UoW)', icon: 'workflow', stroke: PALETTE.compute, tabW: 318 });

  const p1 = d.iconCard({ x: 554, y: 126, w: 380, h: 132, icon: 'database', tileBg: PALETTE.compute, title: 'Pha 1: Đọc ngắn & Giải phóng DB', lines: ['• Đọc câu hỏi, Rubric, trạng thái', '• Kiểm tra Idempotency', '• Đóng kết nối DB trước I/O chậm'], stroke: PALETTE.compute });
  const p2 = d.iconCard({ x: 554, y: 342, w: 380, h: 132, icon: 'sparkles', tileBg: PALETTE.security, title: 'Pha 2: Xử lý I/O Nặng (Ngoài khóa)', lines: ['• Grader ≤ 15s / Copilot ≤ 45s (+Fallback)', '• Hoặc chạy Code Sandbox (≤ 3s)', '• Không chiếm giữ DB Connection Pool'], fill: '#FFFBEB', stroke: PALETTE.security });
  const p3 = d.iconCard({ x: 554, y: 558, w: 380, h: 132, icon: 'check-circle-2', tileBg: PALETTE.data, title: 'Pha 3: Ghi Nguyên tử (ACID)', lines: ['• Ghi attempt & user_node_competency', '• Ghi outbox_events cùng 1 commit', '• Bảo đảm tính nhất quán trạng thái'], fill: '#F0FDFA', stroke: PALETTE.data });

  d.stepCircle({ cx: 562, cy: 132, num: '1', fill: PALETTE.compute });
  d.stepCircle({ cx: 562, cy: 348, num: '2', fill: PALETTE.security });
  d.stepCircle({ cx: 562, cy: 564, num: '3', fill: PALETTE.data });

  d.edge({ source: p1, target: p2, value: 'Context dữ liệu (0 lock)', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.compute });
  d.edge({ source: p2, target: p3, value: 'Điểm & Kết quả chấm', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.security });

  // Column C: Transactional Outbox -> Redis 7 Streams (x=1030..1508; 68px clean highway at x=962..1030!)
  d.zone({ x: 1030, y: 68, w: 478, h: 722, title: 'C. Đồng bộ Tin cậy (Outbox → Streams)', icon: 'refresh-cw', stroke: PALETTE.data, tabW: 344 });

  const oTbl = d.dbCylinder({ x: 1110, y: 114, w: 318, h: 94, title: 'Bảng outbox_events', lines: ['status = pending • ACID'] });
  const oRelay = d.processCard({ x: 1110, y: 248, w: 318, h: 76, icon: 'refresh-cw', tileBg: PALETTE.compute, title: 'OutboxRelay Worker', lines: ['FOR UPDATE SKIP LOCKED (<500ms)'] });
  const oStream = d.streamDrum({ x: 1110, y: 364, w: 318, h: 80, title: 'Redis 7 Streams', lines: ['Consumer Group • XAUTOCLAIM'] });
  const oDec = d.diamond({ x: 1164, y: 484, w: 210, h: 92, label: 'Đã xử lý?<br/>(consumed_events)' });
  const oSkip = d.iconCard({ x: 1048, y: 626, w: 186, h: 66, icon: 'shield-check', tileBg: PALETTE.actor, title: 'Bỏ qua (Idempotent)', lines: ['Chống xử lý trùng lặp'], tileSize: 30, fontSize: 10.4, stroke: PALETTE.actor });
  const oCons = d.processCard({ x: 1252, y: 622, w: 238, h: 74, icon: 'brain-circuit', tileBg: PALETTE.ai, title: 'Cập nhật AI State', lines: ['Feature Cache & Buffer'], fill: '#F5F3FF', stroke: PALETTE.ai });

  // Clean commit bridge up the empty 68px highway (x=994) into oTbl -> ZERO crossings!
  d.edge({
    source: p3,
    target: oTbl,
    value: 'Commit<br/>ACID',
    exitX: 1,
    exitY: 0.5,
    entryX: 0,
    entryY: 0.5,
    points: [[994, 624], [994, 161]],
    labelX: 994,
    labelY: 394,
    stroke: PALETTE.data,
    labelBold: true,
  });

  d.edge({ source: oTbl, target: oRelay, value: 'Quét định kỳ', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: oRelay, target: oStream, value: 'XADD', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.edge({ source: oStream, target: oDec, value: 'XREADGROUP', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.compute });
  d.edge({ source: oDec, target: oSkip, value: 'Có', exitX: 0, exitY: 0.5, entryX: 0.5, entryY: 0, points: [[1141, 530], [1141, 606]], labelX: 1141, labelY: 576, stroke: PALETTE.actor });
  d.edge({ source: oDec, target: oCons, value: 'Chưa', exitX: 1, exitY: 0.5, entryX: 0.5, entryY: 0, points: [[1371, 530]], labelX: 1371, labelY: 576, stroke: PALETTE.ai });

  d.legendBar({
    y: 810,
    items: [
      { kind: 'line', color: PALETTE.compute, label: 'Luồng gọi đồng bộ / DTO' },
      { kind: 'line', color: '#475569', dashed: true, label: 'Dependency Inversion (DIP)' },
      { kind: 'cylinder', label: 'Bảng Outbox ACID' },
      { kind: 'process', label: 'Worker / Tiến trình nền' },
      { kind: 'drum', label: 'Redis 7 Streams Queue' },
      { kind: 'diamond', label: 'Kiểm tra Idempotency' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_26_lld_clean_arch_uow_outbox.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 6. Hình 2.27: LLD Pedagogical State Machine (3-Phase Landscape UML 2.5)
// -----------------------------------------------------------------------------
function buildFig227() {
  const d = new DrawioBuilder('LLD_Pedagogical_State_Machine', 1540, 824);
  d.titleBanner('STATE MACHINE DIAGRAM — PEDAGOGICAL CONCEPT LIFECYCLE');

  // Phase 1: Unlock & Playbook (x=32..460)
  d.zone({ x: 32, y: 68, w: 428, h: 664, title: 'Pha 1: Mở khóa & Học nền tảng', icon: 'lock', stroke: PALETTE.navy, tabW: 286 });

  const start1 = d.box({ x: 236, y: 112, w: 20, h: 20, value: '', fill: PALETTE.navy, stroke: PALETTE.navy, shape: 'ellipse' });
  const sLocked = d.iconCard({ x: 116, y: 162, w: 260, h: 62, icon: 'lock', tileBg: PALETTE.actor, title: 'Locked', lines: ['Khởi tạo (Tiên quyết < 0,75)'], stroke: PALETTE.actor, tileSize: 32 });
  const sAvail = d.iconCard({ x: 52, y: 294, w: 182, h: 66, icon: 'check-circle-2', tileBg: PALETTE.compute, title: 'Available', lines: ['Sẵn sàng học mới'], stroke: PALETTE.compute, tileSize: 32, fontSize: 10.8 });
  const sPlaced = d.iconCard({ x: 258, y: 294, w: 186, h: 66, icon: 'zap', tileBg: PALETTE.security, title: 'PlacementCleared', lines: ['Mở con • Chờ đào sâu'], fill: '#FFFBEB', stroke: PALETTE.security, tileSize: 32, fontSize: 10.6 });
  const sPlaybook = d.iconCard({ x: 64, y: 432, w: 246, h: 68, icon: 'book-open', tileBg: PALETTE.compute, title: 'PlaybookInProgress', lines: ['Playbook 5 khối • Quick Check'], stroke: PALETTE.compute, tileSize: 34 });
  const sQcPass = d.iconCard({ x: 64, y: 584, w: 246, h: 68, icon: 'check-circle-2', tileBg: PALETTE.data, title: 'QuickCheckPassed', lines: ['depth ≥ 0,25 • Mở khóa 5 Tầng'], fill: '#F0FDFA', stroke: PALETTE.data, tileSize: 34 });

  d.edge({ source: start1, target: sLocked, exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.navy });
  d.edge({ source: sLocked, target: sAvail, value: '[Đủ tiên quyết]', exitX: 0.25, exitY: 1, entryX: 0.5, entryY: 0, points: [[181, 256], [143, 256]], labelX: 138, labelY: 256, stroke: PALETTE.compute });
  d.edge({ source: sLocked, target: sPlaced, value: '[Xếp lớp ≤ 0,50]', exitX: 0.75, exitY: 1, entryX: 0.5, entryY: 0, points: [[311, 256], [351, 256]], labelX: 356, labelY: 256, stroke: PALETTE.security });
  d.edge({ source: sAvail, target: sPlaybook, exitX: 0.5, exitY: 1, entryX: 0.32, entryY: 0, stroke: PALETTE.compute });
  d.edge({ source: sPlaced, target: sPlaybook, value: '[Từ Tầng 1]', exitX: 0.5, exitY: 1, entryX: 0.78, entryY: 0, points: [[351, 394], [256, 394]], labelX: 312, labelY: 394, stroke: PALETTE.security });
  d.edge({ source: sPlaybook, target: sPlaybook, value: '[< 80% • Chờ 20s]', exitX: 1, exitY: 0.3, entryX: 1, entryY: 0.72, points: [[334, 452], [334, 481]], labelX: 392, labelY: 466, stroke: PALETTE.security });
  d.edge({ source: sPlaybook, target: sQcPass, value: '[Quick Check ≥ 80%]', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });

  // Phase 2: 5-Depth Probing & Lab (x=504..1074)
  d.zone({ x: 504, y: 68, w: 570, h: 664, title: 'Pha 2: Đào sâu 5 Tầng & Thực hành Lab', icon: 'layers', stroke: PALETTE.compute, tabW: 348 });

  // Composite State Probing5Depth
  const probingBox = d.box({ x: 526, y: 112, w: 526, h: 312, value: '', fill: '#F8FAFF', stroke: PALETTE.compute, strokeWidth: 1.6, arcSize: 6 });
  d.box({ x: 526, y: 112, w: 526, h: 30, value: '<b>Probing5Depth — Trạng thái phức hợp (Đào sâu 5 Tầng)</b>', fill: '#DBEAFE', stroke: PALETTE.compute, strokeWidth: 1.4, fontColor: PALETTE.navy, fontSize: 11, arcSize: 4 });

  const start2 = d.box({ x: 544, y: 214, w: 16, h: 16, value: '', fill: PALETTE.compute, stroke: PALETTE.compute, shape: 'ellipse' });
  const sT12 = d.iconCard({ x: 586, y: 190, w: 176, h: 64, icon: 'clipboard-check', tileBg: PALETTE.compute, title: 'Tier1_2_MCQ', lines: ['T1–T2 Trắc nghiệm'], stroke: PALETTE.compute, tileSize: 30, fontSize: 10.6 });
  const sT35 = d.iconCard({ x: 828, y: 190, w: 204, h: 64, icon: 'sparkles', tileBg: PALETTE.ai, title: 'Tier3_5_Rubric', lines: ['T3–T5 Tự luận Rubric'], fill: '#F5F3FF', stroke: PALETTE.ai, tileSize: 30, fontSize: 10.6 });
  const sRem = d.iconCard({ x: 806, y: 334, w: 226, h: 64, icon: 'alert-triangle', tileBg: PALETTE.security, title: 'RemediationPlan', lines: ['Ôn Playbook & Tiên quyết'], fill: '#FFFBEB', stroke: PALETTE.security, tileSize: 30, fontSize: 10.6 });

  d.edge({ source: start2, target: sT12, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: sT12, target: sT35, value: '[Đạt T1–T2]', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: sT35, target: sT35, value: '[< 3 lượt + Socratic]', exitX: 0.28, exitY: 0, entryX: 0.72, entryY: 0, points: [[885, 166], [975, 166]], labelX: 930, labelY: 160, stroke: PALETTE.ai });
  d.edge({ source: sT35, target: sRem, value: '[Sai 3 lượt]', exitX: 0.25, exitY: 1, entryX: 0.32, entryY: 0, labelX: 856, labelY: 294, stroke: PALETTE.security });
  d.edge({ source: sRem, target: sT35, value: '[Ôn xong]', exitX: 0.78, exitY: 0, entryX: 0.78, entryY: 1, labelX: 992, labelY: 294, stroke: PALETTE.data });

  // Clean gutter bridge from QuickCheckPassed -> Probing5Depth
  d.edge({ source: sQcPass, target: probingBox, value: '[Mở<br/>5 tầng]', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.36, points: [[482, 618], [482, 224]], labelX: 482, labelY: 422, stroke: PALETTE.compute, labelBold: true });

  const sLab = d.iconCard({ x: 530, y: 496, w: 222, h: 72, icon: 'terminal', tileBg: PALETTE.security, title: 'LabUnlocked', lines: ['Code Fix / PR / Incident'], fill: '#FFFBEB', stroke: PALETTE.security, tileSize: 34 });
  const sMaster = d.iconCard({ x: 848, y: 496, w: 204, h: 72, icon: 'check-circle-2', tileBg: PALETTE.data, title: 'Mastered', lines: ['Làm chủ (depth = 1,00)'], fill: '#ECFDF5', stroke: PALETTE.data, tileSize: 34 });
  const spineNote = d.box({ x: 848, y: 626, w: 204, h: 48, value: '<b>Đồng bộ Core Spine</b><br/>Cập nhật chéo 6 khái niệm lõi', fill: '#F0FDFA', stroke: PALETTE.data, dashed: true, fontSize: 10.2, fontColor: '#0F766E' });

  d.edge({ source: probingBox, target: sLab, value: '[depth ≥ 0,75 & T5]', exitX: 0.219, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.security });
  d.edge({ source: sLab, target: sLab, value: '[/run RO hoặc < 0,75]', exitX: 0.32, exitY: 1, entryX: 0.68, entryY: 1, points: [[601, 594], [681, 594]], labelX: 641, labelY: 604, stroke: PALETTE.security });
  d.edge({ source: sLab, target: sMaster, value: '[Lab ≥ 0,75]', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data, labelBold: true });
  d.edge({ source: sMaster, target: spineNote, exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, dashed: true, stroke: PALETTE.data });

  // Phase 3: Spaced Repetition Ebbinghaus (x=1158..1508; 84px clean gutter from Mastered!)
  d.zone({ x: 1158, y: 68, w: 350, h: 664, title: 'Pha 3: Duy trì Trí nhớ Ebbinghaus', icon: 'refresh-cw', stroke: PALETTE.data, tabW: 326 });

  const sSnooze = d.iconCard({ x: 1192, y: 274, w: 282, h: 72, icon: 'clock', tileBg: PALETTE.actor, title: 'Snoozed24h', lines: ['Hoãn 24h • alternative_action'], dashed: true, stroke: PALETTE.actor, tileSize: 34 });
  const sReview = d.iconCard({ x: 1192, y: 492, w: 282, h: 78, icon: 'refresh-cw', tileBg: PALETTE.security, title: 'SpacedReview', lines: ['Ôn tập giãn cách (Ebbinghaus)'], fill: '#FFFBEB', stroke: PALETTE.security, tileSize: 34 });
  d.box({ x: 1184, y: 610, w: 298, h: 92, value: '<b>Hàm suy giảm trí nhớ R(t) = e^(−Δt/S)</b><br/>• R < 0,72: Vùng ôn chủ động (cảnh báo < 0,60)<br/>• R < 0,45: Ép ưu tiên ôn tập<br/>• Ôn ≥ 0,75 → R = 1,0 và tăng độ bền S', fill: '#F0FDFA', stroke: PALETTE.data, fontSize: 10.2, fontColor: '#0F172A', align: 'left', spacingLeft: 10 });

  // Parallel Mastered <-> SpacedReview edges across wide 84px gutter
  d.edge({ source: sMaster, target: sReview, value: '[R(t) < 0,72 / 0,60]', exitX: 1, exitY: 0.28, entryX: 0, entryY: 0.31, labelX: 1116, labelY: 496, stroke: PALETTE.security });
  d.edge({ source: sReview, target: sMaster, value: '[Ôn ≥ 0,75]', exitX: 0, exitY: 0.72, entryX: 1, entryY: 0.75, labelX: 1116, labelY: 566, stroke: PALETTE.data });

  // Parallel SpacedReview <-> Snoozed24h vertical transitions
  d.edge({ source: sReview, target: sSnooze, value: '[Hoãn 24h]', exitX: 0.3, exitY: 0, entryX: 0.3, entryY: 1, labelX: 1236, labelY: 420, stroke: PALETTE.actor });
  d.edge({ source: sSnooze, target: sReview, value: '[Hết 24 giờ]', exitX: 0.72, exitY: 1, entryX: 0.72, entryY: 0, labelX: 1436, labelY: 420, stroke: PALETTE.security });

  d.legendBar({
    y: 754,
    items: [
      { kind: 'dot', color: PALETTE.navy, label: 'Điểm bắt đầu (●)' },
      { kind: 'stateBox', color: PALETTE.compute, fill: '#FFFFFF', label: 'Trạng thái Học & Đào sâu' },
      { kind: 'stateBox', color: PALETTE.security, fill: '#FFFBEB', label: 'Cảnh báo / Lab / Ôn tập' },
      { kind: 'stateBox', color: PALETTE.data, fill: '#ECFDF5', label: 'Đạt ngưỡng / Mastered' },
      { kind: 'line', color: PALETTE.compute, label: 'Chuyển trạng thái [Guard]' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_27_state_machine_lld.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 0. Hình 2.21: UML 2.5 Class Diagram (Balanced 2x2 Bounded Contexts)
// -----------------------------------------------------------------------------
function buildFig221() {
  const d = new DrawioBuilder('UML_Class_Diagram_4_Contexts', 1540, 1166);
  d.titleBanner('CLASS DIAGRAM — CORE DOMAIN ENTITIES (4 BOUNDED CONTEXTS)');

  // 1. Top-Left: auth_svc (x=32..562, y=68..514)
  d.zone({ x: 32, y: 68, w: 530, h: 446, title: 'Miền Định danh: auth_svc', icon: 'key-round', stroke: PALETTE.navy, tabW: 250 });

  const cUser = d.umlClass({
    x: 184,
    y: 108,
    w: 266,
    name: 'User',
    attrs: [
      'id: uuid',
      'username: string',
      'email: string',
      'password_hash: string',
      'role: string',
      'cohort_type: string',
      'is_active: bool',
    ],
    methods: ['verifyPassword(raw): bool'],
    headerFill: '#E2E8F0',
    stroke: PALETTE.navy,
  });
  const cOAuth = d.umlClass({
    x: 82,
    y: 368,
    w: 214,
    name: 'UserOAuthIdentity',
    attrs: ['id: uuid', 'user_id: uuid', 'provider: string', 'provider_user_id: string'],
    headerFill: '#E2E8F0',
    stroke: PALETTE.navy,
  });
  const cToken = d.umlClass({
    x: 320,
    y: 368,
    w: 222,
    name: 'EmailVerificationToken',
    attrs: ['id: uuid', 'user_id: uuid', 'token_hash: string', 'expires_at: datetime'],
    headerFill: '#E2E8F0',
    stroke: PALETTE.navy,
  });

  d.edge({ source: cUser.id, target: cOAuth.id, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', exitX: 0.34, exitY: 1, entryX: 0.5, entryY: 0, points: [[274, 324], [189, 324]], stroke: PALETTE.navy });
  d.mult(258, 292, '1');
  d.mult(172, 354, '0..*');

  d.edge({ source: cUser.id, target: cToken.id, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', exitX: 0.72, exitY: 1, entryX: 0.5, entryY: 0, points: [[376, 324], [431, 324]], stroke: PALETTE.navy });
  d.mult(392, 292, '1');
  d.mult(448, 354, '0..*');

  // 2. Top-Right: assess_svc (x=676..1508, y=68..514)
  d.zone({ x: 676, y: 68, w: 832, h: 446, title: 'Miền Đánh giá & Trí nhớ: assess_svc', icon: 'clipboard-check', stroke: PALETTE.compute, tabW: 320 });

  const cPath = d.umlClass({
    x: 702,
    y: 108,
    w: 306,
    name: 'UserLearningPath',
    attrs: [
      'id: uuid',
      'user_id: uuid',
      'domain_slug: string',
      'goal_blueprint_slug: string',
      'path_mode: string',
      'status: string',
    ],
    headerFill: '#DBEAFE',
    stroke: PALETTE.compute,
  });
  const cComp = d.umlClass({
    x: 702,
    y: 288,
    w: 306,
    name: 'UserNodeCompetency',
    attrs: [
      'user_id: uuid',
      'concept_slug: string',
      'depth_level_norm: float',
      'highest_verified_tier: int',
      'stability_s: float',
      'placement_cleared: bool',
    ],
    methods: ['computeRetention(now): float'],
    headerFill: '#DBEAFE',
    stroke: PALETTE.compute,
  });
  const cSess = d.umlClass({
    x: 1142,
    y: 108,
    w: 340,
    name: 'AssessmentSession',
    attrs: [
      'id: uuid',
      'user_id: uuid',
      'concept_slug: string',
      'session_mode: string',
      'current_depth_tier: int',
      'consecutive_fails_at_tier: int',
      'status: string',
    ],
    headerFill: '#DBEAFE',
    stroke: PALETTE.compute,
  });
  const cAtt = d.umlClass({
    x: 1142,
    y: 332,
    w: 340,
    name: 'AttemptRecord',
    attrs: [
      'id: uuid',
      'session_id: uuid',
      'submission_id: uuid',
      'step_score: float',
      'passed: bool',
      'grader_source: string',
    ],
    headerFill: '#DBEAFE',
    stroke: PALETTE.compute,
  });

  d.edge({ source: cPath.id, target: cComp.id, endArrow: 'none', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.compute });
  d.mult(872, 248, '1');
  d.mult(876, 276, '0..*');

  d.edge({ source: cSess.id, target: cAtt.id, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.compute });
  d.mult(1328, 266, '1');
  d.mult(1332, 318, '0..*');

  // Missing link fixed: AssessmentSession -> UserNodeCompetency (clean corridor x=1008..1142)
  d.edge({
    source: cSess.id,
    target: cComp.id,
    value: 'cập nhật<br/>năng lực',
    dashed: true,
    endArrow: 'open',
    exitX: 0,
    exitY: 0.72,
    entryX: 1,
    entryY: 0.24,
    points: [[1075, 211], [1075, 325]],
    labelX: 1075,
    labelY: 268,
    stroke: PALETTE.compute,
  });
  d.mult(1124, 198, '0..*');
  d.mult(1024, 310, '1');

  // 3. Bottom-Left: rec_ai_svc (x=32..562, y=566..1088)
  d.zone({ x: 32, y: 566, w: 530, h: 522, title: 'Miền AI Khuyến nghị: rec_ai_svc', icon: 'brain-circuit', stroke: PALETTE.ai, tabW: 295 });

  const cReg = d.umlClass({
    x: 184,
    y: 602,
    w: 338,
    name: 'ModelRegistry',
    attrs: [
      'id: uuid',
      'version_tag: string',
      'checkpoint_path: string',
      'checkpoint_sha256: string',
      'gate_verdict: string',
      'is_active: bool',
    ],
    headerFill: '#EDE9FE',
    stroke: PALETTE.ai,
  });
  const cLog = d.umlClass({
    x: 184,
    y: 774,
    w: 338,
    name: 'RecommendationLog',
    attrs: [
      'id: uuid',
      'user_id: uuid',
      'recommended_concept_slug: string',
      'recommended_mode: string',
      'policy_source: string',
      'behavior_prob: float',
    ],
    headerFill: '#EDE9FE',
    stroke: PALETTE.ai,
  });
  const cBuf = d.umlClass({
    x: 184,
    y: 944,
    w: 338,
    name: 'RlExperienceBuffer',
    attrs: [
      'id: uuid',
      'user_id: uuid',
      'concept_slug: string',
      'graph_version: int',
      'reward: float',
      'behavior_prob: float',
    ],
    headerFill: '#EDE9FE',
    stroke: PALETTE.ai,
  });

  d.edge({ source: cReg.id, target: cLog.id, value: 'sinh gợi ý', dashed: true, endArrow: 'open', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, labelX: 406, labelY: 752, stroke: PALETTE.ai });
  d.mult(338, 740, '1');
  d.mult(334, 762, '0..*');

  d.edge({ source: cLog.id, target: cBuf.id, value: 'thu thập phản hồi', dashed: true, endArrow: 'open', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, labelX: 422, labelY: 922, stroke: PALETTE.ai });
  d.mult(338, 910, '1');
  d.mult(334, 932, '0..*');

  // 4. Bottom-Right: content_svc (x=676..1508, y=566..1088)
  d.zone({ x: 676, y: 566, w: 832, h: 522, title: 'Miền Học liệu & Đồ thị: content_svc', icon: 'book-open', stroke: PALETTE.data, tabW: 324 });

  const cDomain = d.umlClass({
    x: 696,
    y: 616,
    w: 210,
    name: 'Domain',
    attrs: [
      'slug: string',
      'title: string',
      'graph_version: int',
      'content_version: int',
      'lifecycle_status: string',
    ],
    methods: ['validateAcyclic(): bool'],
    headerFill: '#CCFBF1',
    stroke: PALETTE.data,
  });
  const cMap = d.umlClass({
    x: 974,
    y: 616,
    w: 242,
    name: 'DomainConceptMap',
    attrs: [
      'domain_slug: string',
      'concept_slug: string',
      'tier: int',
      'is_shared: bool',
      'lifecycle_status: string',
    ],
    headerFill: '#CCFBF1',
    stroke: PALETTE.data,
  });
  const cLab = d.umlClass({
    x: 1280,
    y: 616,
    w: 204,
    name: 'CodeChallenge',
    attrs: ['id: uuid', 'concept_slug: string', 'lab_type: string', 'language: string', 'timeout_ms: int'],
    headerFill: '#CCFBF1',
    stroke: PALETTE.data,
  });
  const cQuest = d.umlClass({
    x: 974,
    y: 884,
    w: 242,
    name: 'DepthQuestion',
    attrs: ['id: uuid', 'concept_slug: string', 'depth_tier: int', 'task_type: string', 'options_json: jsonb'],
    headerFill: '#CCFBF1',
    stroke: PALETTE.data,
  });
  const cRubric = d.umlClass({
    x: 1280,
    y: 884,
    w: 204,
    name: 'GradingRubric',
    attrs: ['id: uuid', 'question_id: uuid', 'criteria_json: jsonb'],
    methods: ['evaluate(answer): float'],
    headerFill: '#CCFBF1',
    stroke: PALETTE.data,
  });

  d.edge({ source: cDomain.id, target: cMap.id, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', exitX: 1, exitY: 0.42, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.mult(922, 662, '1');
  d.mult(956, 662, '0..*');

  d.edge({ source: cMap.id, target: cLab.id, startArrow: 'diamondThin', startFill: 0, endArrow: 'none', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.mult(1234, 662, '1');
  d.mult(1262, 662, '0..*');

  d.edge({ source: cMap.id, target: cQuest.id, startArrow: 'diamondThin', startFill: 0, endArrow: 'none', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, stroke: PALETTE.data });
  d.mult(1112, 748, '1');
  d.mult(1114, 868, '0..*');

  d.edge({ source: cQuest.id, target: cRubric.id, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.mult(1234, 930, '1');
  d.mult(1262, 930, '0..1');

  // 5. Cross-Schema Logical References (wide corridors, zero collisions!)
  d.edge({ source: cUser.id, target: cPath.id, value: 'định danh logic<br/>(user_id)', dashed: true, endArrow: 'open', exitX: 1, exitY: 0.38, entryX: 0, entryY: 0.5, labelX: 608, labelY: 172, stroke: '#475569' });
  d.mult(468, 156, '1');
  d.mult(686, 156, '0..*');

  d.edge({
    source: cUser.id,
    target: cLog.id,
    value: 'nhận khuyến nghị<br/>(user_id)',
    dashed: true,
    endArrow: 'open',
    exitX: 0,
    exitY: 0.34,
    entryX: 0,
    entryY: 0.5,
    points: [[54, 165], [54, 838]],
    labelX: 114,
    labelY: 540,
    stroke: '#475569',
  });
  d.mult(168, 150, '1');
  d.mult(168, 822, '0..*');

  d.edge({
    source: cComp.id,
    target: cMap.id,
    value: 'tham chiếu logic (concept_slug)',
    dashed: true,
    endArrow: 'open',
    exitX: 0.5,
    exitY: 1,
    entryX: 0.5,
    entryY: 0,
    points: [[855, 540], [1095, 540]],
    labelX: 980,
    labelY: 540,
    stroke: '#475569',
  });
  d.mult(838, 460, '0..*');
  d.mult(1114, 602, '1');

  d.legendBar({
    y: 1104,
    items: [
      { kind: 'line', color: PALETTE.navy, startArrow: 'diamondThin', startFill: 1, endArrow: 'none', label: 'Hợp thành (Composition ♦—)' },
      { kind: 'line', color: PALETTE.data, startArrow: 'diamondThin', startFill: 0, endArrow: 'none', label: 'Tập hợp (Aggregation ◇—)' },
      { kind: 'line', color: PALETTE.compute, endArrow: 'none', label: 'Liên kết Nội miền (Association)' },
      { kind: 'line', color: '#475569', dashed: true, endArrow: 'open', label: 'Tham chiếu Logic Liên lược đồ' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_21_class_diagram.drawio'), d.toXml(), 'utf-8');
}

// -----------------------------------------------------------------------------
// 8. Hình 2.29: GNN-PPO Training, Zero-Torch Serving & Safe Online RL Pipeline
// -----------------------------------------------------------------------------
function buildFig229() {
  const d = new DrawioBuilder('GNN_PPO_Pipeline', 1540, 910);
  d.titleBanner('GNN-PPO TRAINING, ZERO-TORCH SERVING & SAFE ONLINE RL PIPELINE');

  // Tier 1: Offline Training & 8-Gate Verification (y=68..258)
  d.leftTier({
    x: 32,
    y: 68,
    w: 1476,
    h: 190,
    title: '1. Huấn luyện Offline\n& Kiểm định 8 cổng',
    icon: 'brain-circuit',
    stroke: PALETTE.ai,
    fill: '#FAF9FF',
    tabFill: '#EDE9FE',
    iconColor: PALETTE.ai,
  });

  const t1Dag = d.iconCard({
    x: 192,
    y: 112,
    w: 274,
    h: 98,
    icon: 'workflow',
    tileBg: PALETTE.data,
    title: 'master_se_dag.json',
    lines: ['33 nút + 10 Zero-Shot', 'DAG SHA-256 cố định'],
    stroke: PALETTE.data,
  });
  const t1Sim = d.processCard({
    x: 504,
    y: 112,
    w: 294,
    h: 98,
    icon: 'cpu',
    tileBg: PALETTE.ai,
    title: 'Simulator & GNN-PPO',
    lines: ['14 chiều Zero-Leakage', '3 seeds × 350k (PyTorch)'],
    fill: '#FFFFFF',
    stroke: PALETTE.ai,
  });
  const t1Gate = d.iconCard({
    x: 836,
    y: 112,
    w: 288,
    h: 98,
    icon: 'shield-check',
    tileBg: PALETTE.security,
    title: '8 Hard Exit Gates',
    lines: ['5/5 Sanity • Parity ≤ 10⁻⁵', 'Đạt ZPD & hoàn thành'],
    fill: '#FFFBEB',
    stroke: PALETTE.security,
  });
  const t1Ckpt = d.iconCard({
    x: 1162,
    y: 112,
    w: 324,
    h: 98,
    icon: 'box',
    tileBg: PALETTE.ai,
    title: 'Checkpoint Archive (.zip)',
    lines: ['weights.npz + metadata.json', 'Khóa băm SHA-256 xác thực'],
    fill: '#EEF2FF',
    stroke: PALETTE.ai,
  });

  d.edge({ source: t1Dag, target: t1Sim, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: t1Sim, target: t1Gate, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.ai });
  d.edge({ source: t1Gate, target: t1Ckpt, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.security });

  // Tier 2: Zero-Torch Real-Time Serving (y=292..514)
  d.leftTier({
    x: 32,
    y: 292,
    w: 1476,
    h: 222,
    title: '2. Suy luận Thực tế\nZero-Torch CPU',
    icon: 'zap',
    stroke: PALETTE.compute,
    fill: '#F7FAFF',
    tabFill: '#DBEAFE',
    iconColor: PALETTE.compute,
  });

  const t2Lru = d.iconCard({
    x: 726,
    y: 304,
    w: 246,
    h: 68,
    icon: 'lock',
    tileBg: PALETTE.security,
    title: 'LRUCheckpointProvider',
    lines: ['SHA-256 & Path Guard'],
    fill: '#FFFBEB',
    stroke: PALETTE.security,
    tileSize: 32,
  });
  const t2Fs = d.dbCylinder({
    x: 192,
    y: 398,
    w: 232,
    h: 94,
    title: 'Feature Store',
    lines: ['Redis Cache + PG16'],
  });
  const t2Obs = d.iconCard({
    x: 456,
    y: 404,
    w: 238,
    h: 86,
    icon: 'layers',
    tileBg: PALETTE.compute,
    title: 'GraphObsBuilder',
    lines: ['(N×14, A_in, A_out)', 'Ebbinghaus & Fatigue'],
    stroke: PALETTE.compute,
  });
  const t2Np = d.processCard({
    x: 726,
    y: 404,
    w: 246,
    h: 86,
    icon: 'cpu',
    tileBg: PALETTE.ai,
    title: 'NumpyGnnPredictor',
    lines: ['Pure-NumPy (< 5 ms CPU)'],
    fill: '#FFFFFF',
    stroke: PALETTE.ai,
  });
  const t2Guard = d.iconCard({
    x: 1004,
    y: 404,
    w: 242,
    h: 86,
    icon: 'shield-check',
    tileBg: PALETTE.security,
    title: 'PolicyGuardrailStrategy',
    lines: ['Mask • ZPD • R < 0,45', 'Cấp 3 bước lộ trình'],
    fill: '#FFFBEB',
    stroke: PALETTE.security,
  });
  const t2Ui = d.iconCard({
    x: 1278,
    y: 404,
    w: 210,
    h: 86,
    icon: 'sparkles',
    tileBg: PALETTE.navy,
    title: 'Plumi UI & Logs',
    lines: ['Giải thích + Rec Logs'],
    stroke: PALETTE.navy,
  });

  d.edge({ source: t2Fs, target: t2Obs, exitX: 1, exitY: 0.56, entryX: 0, entryY: 0.5, stroke: PALETTE.data });
  d.edge({ source: t2Obs, target: t2Np, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.compute });
  d.edge({ source: t2Np, target: t2Guard, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.ai });
  d.edge({ source: t2Guard, target: t2Ui, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.security });
  d.edge({ source: t2Lru, target: t2Np, value: 'nạp trọng số', exitX: 0.5, exitY: 1, entryX: 0.5, entryY: 0, labelX: 849, labelY: 388, stroke: PALETTE.security });

  // Inter-tier 1 -> 2: Checkpoint Archive -> LRUCheckpointProvider
  d.edge({
    source: t1Ckpt,
    target: t2Lru,
    value: 'Nạp bản gốc (SHA-256)',
    dashed: true,
    exitX: 0.5,
    exitY: 1,
    entryX: 0.5,
    entryY: 0,
    points: [[1324, 274], [849, 274]],
    labelX: 1086,
    labelY: 274,
    stroke: PALETTE.ai,
  });

  // Tier 3: Safe Micro-Batch Online RL & Governance (y=548..834)
  d.leftTier({
    x: 32,
    y: 548,
    w: 1476,
    h: 286,
    title: '3. Safe Micro-Batch\nOnline RL & Quản trị',
    icon: 'refresh-cw',
    stroke: PALETTE.data,
    fill: '#F5FBFA',
    tabFill: '#CCFBF1',
    iconColor: PALETTE.data,
  });

  const t3Stream = d.streamDrum({
    x: 192,
    y: 574,
    w: 270,
    h: 82,
    title: 'Redis Streams',
    lines: ['CompetencyUpdatedEvent', 'Khớp outcome Rec Logs'],
  });
  const t3Buf = d.dbCylinder({
    x: 502,
    y: 568,
    w: 300,
    h: 92,
    title: 'rl_experience_buffer',
    lines: ['Lọc non-demo & đồng nhất', '(graph_ver, content_ver)'],
  });
  const t3Upd = d.processCard({
    x: 842,
    y: 574,
    w: 300,
    h: 82,
    icon: 'cpu',
    tileBg: PALETTE.ai,
    title: 'Micro-Batch Actor Update',
    lines: ['Analytical PPO • β_KL', 'Backtracking Line Search'],
    fill: '#FFFFFF',
    stroke: PALETTE.ai,
  });
  const t3Eval = d.iconCard({
    x: 1182,
    y: 574,
    w: 306,
    h: 82,
    icon: 'shield-alert',
    tileBg: PALETTE.security,
    title: 'Safety Evaluation Gate',
    lines: ['200 Kịch bản • KL ≤ 0,02', 'Unmask < 5% • Reward ≥ 98%'],
    fill: '#FFFBEB',
    stroke: PALETTE.security,
  });

  // Row B inside Tier 3 (flows cleanly from Diamond -> PASSED left / BLOCKED right)
  const t3Reg = d.dbCylinder({
    x: 670,
    y: 716,
    w: 332,
    h: 96,
    title: 'model_registry & Rollback',
    lines: ['Kích hoạt (Advisory Lock)', 'Hoàn tác 1-Click (< 2 giây)'],
    fill: '#ECFDF5',
    stroke: PALETTE.data,
  });
  const t3Dec = d.diamond({
    x: 1080,
    y: 718,
    w: 120,
    h: 88,
    label: 'PASSED?',
  });
  const t3Block = d.iconCard({
    x: 1254,
    y: 722,
    w: 234,
    h: 80,
    icon: 'ban',
    tileBg: PALETTE.danger,
    title: 'online_eval_runs',
    lines: ['BLOCKED (từ chối kích hoạt)'],
    fill: '#FEF2F2',
    stroke: PALETTE.danger,
    tileSize: 32,
  });

  d.edge({ source: t3Stream, target: t3Buf, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.56, stroke: PALETTE.data });
  d.edge({ source: t3Buf, target: t3Upd, exitX: 1, exitY: 0.56, entryX: 0, entryY: 0.5, stroke: PALETTE.ai });
  d.edge({ source: t3Upd, target: t3Eval, exitX: 1, exitY: 0.5, entryX: 0, entryY: 0.5, stroke: PALETTE.security });

  d.edge({
    source: t3Eval,
    target: t3Dec,
    value: 'Chấm 4 ngưỡng',
    exitX: 0.5,
    exitY: 1,
    entryX: 0.5,
    entryY: 0,
    points: [[1335, 688], [1140, 688]],
    labelX: 1238,
    labelY: 688,
    stroke: PALETTE.security,
  });
  d.edge({
    source: t3Dec,
    target: t3Reg,
    value: '[PASSED]',
    exitX: 0,
    exitY: 0.5,
    entryX: 1,
    entryY: 0.55,
    labelX: 1041,
    labelY: 759,
    stroke: PALETTE.data,
    labelBold: true,
  });
  d.edge({
    source: t3Dec,
    target: t3Block,
    value: '[BLOCKED]',
    exitX: 1,
    exitY: 0.5,
    entryX: 0,
    entryY: 0.5,
    labelX: 1227,
    labelY: 759,
    stroke: PALETTE.danger,
  });

  // Inter-tier 3 -> 2: Model Registry Activate / 1-Click Rollback -> LRUCheckpointProvider
  d.edge({
    source: t3Reg,
    target: t2Lru,
    value: 'Đồng bộ Redis Pointer / 1-Click Rollback',
    dashed: true,
    exitX: 0,
    exitY: 0.55,
    entryX: 0,
    entryY: 0.5,
    points: [[482, 769], [482, 530], [710, 530], [710, 338]],
    labelX: 596,
    labelY: 530,
    stroke: PALETTE.data,
  });

  d.legendBar({
    y: 850,
    items: [
      { kind: 'tile', icon: 'cpu', color: PALETTE.ai, label: 'Thành phần AI / GNN-PPO' },
      { kind: 'process', color: PALETTE.ai, label: 'Tiến trình tính toán / Huấn luyện' },
      { kind: 'cylinder', color: PALETTE.data, label: 'Lưu trữ PostgreSQL / Feature Cache' },
      { kind: 'diamond', color: PALETTE.security, label: 'Cổng quyết định an toàn' },
      { kind: 'line', color: PALETTE.compute, label: 'Luồng thực thi đồng bộ' },
      { kind: 'line', color: PALETTE.data, dashed: true, label: 'Nạp trọng số / Rollback SHA-256' },
    ],
  });

  fs.writeFileSync(path.join(OUT_DIR, 'fig_2_29_rl_pipeline.drawio'), d.toXml(), 'utf-8');
}

buildFig221();
buildFig222();
buildFig223();
buildFig224();
buildFig225();
buildFig226();
buildFig227();
buildFig229();
console.log('Regenerated 8 Architectural Draw.io XML diagrams in', OUT_DIR);
