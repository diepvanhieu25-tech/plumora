import fs from 'node:fs';
import path from 'node:path';

const LUCIDE_ICON_DIR = '/home/diepvanhieu/workspace/plumora/frontend/node_modules/lucide-react/dist/esm/icons';

export const PALETTE = {
  compute: '#1D4ED8',
  navy: '#1E3A5F',
  ai: '#4F46E5',
  data: '#0F766E',
  security: '#D97706',
  actor: '#334155',
  danger: '#DC2626',
};

const REQUIRED_ICONS = [
  'users',
  'user-cog',
  'laptop',
  'globe',
  'network',
  'route',
  'server',
  'box',
  'boxes',
  'container',
  'cpu',
  'layers',
  'book-open',
  'clipboard-check',
  'brain-circuit',
  'terminal',
  'sparkles',
  'database',
  'hard-drive',
  'zap',
  'refresh-cw',
  'shield-check',
  'shield-alert',
  'lock',
  'key-round',
  'fingerprint',
  'ban',
  'file-code-2',
  'workflow',
  'check-circle-2',
  'play',
  'alert-triangle',
  'clock',
];

const nodeCache = new Map();

function loadIconNodes(iconName, depth = 0) {
  if (depth > 3) {
    throw new Error(`Circular alias while loading Lucide icon: ${iconName}`);
  }
  if (nodeCache.has(iconName)) return nodeCache.get(iconName);

  const filePath = path.join(LUCIDE_ICON_DIR, `${iconName}.js`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing Lucide icon file: ${filePath}`);
  }
  const src = fs.readFileSync(filePath, 'utf-8');

  const aliasMatch = src.match(/export\s*\{\s*default\s*\}\s*from\s*'\.\/([^']+)\.js'/);
  if (aliasMatch) {
    const resolved = loadIconNodes(aliasMatch[1], depth + 1);
    nodeCache.set(iconName, resolved);
    return resolved;
  }

  const nodeMatch = src.match(/const\s+__iconNode\s*=\s*(\[[\s\S]*?\]);/);
  if (!nodeMatch) {
    throw new Error(`Unexpected Lucide format in ${filePath}: missing __iconNode`);
  }

  // Static literal array inside lucide-react module
  const parsed = new Function(`return ${nodeMatch[1]};`)();
  nodeCache.set(iconName, parsed);
  return parsed;
}

function escAttr(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderPrimitives(nodes, strokeColor, strokeWidth = 2) {
  const allowedTags = new Set(['path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon']);
  return nodes
    .map(([tag, attrs]) => {
      if (!allowedTags.has(tag)) return '';
      const attrParts = [];
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === 'key') continue;
        attrParts.push(`${k}="${escAttr(v)}"`);
      }
      return `<${tag} ${attrParts.join(' ')}/>`;
    })
    .join('');
}

function toDataUri(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

/**
 * AWS/Azure-style flat rounded architectural icon tile (40x40 viewBox).
 */
export function awsTileUri(iconName, bgColor, glyphColor = '#FFFFFF') {
  const nodes = loadIconNodes(iconName);
  const primitives = renderPrimitives(nodes, glyphColor, 2);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">` +
    `<rect x="1" y="1" width="38" height="38" rx="8" fill="${escAttr(bgColor)}"/>` +
    `<g transform="translate(8,8)" fill="none" stroke="${escAttr(glyphColor)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    primitives +
    `</g></svg>`;
  return toDataUri(svg);
}

/**
 * Crisp monochrome Lucide outline SVG (24x24 viewBox) for headers, badges, and legends.
 */
export function outlineIconUri(iconName, strokeColor = '#1E3A5F', strokeWidth = 2.1) {
  const nodes = loadIconNodes(iconName);
  const primitives = renderPrimitives(nodes, strokeColor, strokeWidth);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">` +
    `<g fill="none" stroke="${escAttr(strokeColor)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">` +
    primitives +
    `</g></svg>`;
  return toDataUri(svg);
}

export function verifyRequiredIcons() {
  for (const name of REQUIRED_ICONS) {
    loadIconNodes(name);
  }
  return REQUIRED_ICONS.length;
}
