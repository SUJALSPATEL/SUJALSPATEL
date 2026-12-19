#!/usr/bin/env node
// SUJAL'S OVERWORLD — portfolio generator.
// Reads projects.config.json + data/inventory.json + GitHub metadata, then writes:
//   assets/overworld.svg, assets/inventory.svg, assets/icons/*.svg,
//   assets/features/*.svg, assets/advancements/*.svg,
//   data/github-cache.json, and the generated README sections.
// No external dependencies. Node 20+.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = path.join(ROOT, 'projects.config.json');
const INVENTORY_PATH = path.join(ROOT, 'data', 'inventory.json');
const CACHE_PATH = path.join(ROOT, 'data', 'github-cache.json');
const README_PATH = path.join(ROOT, 'README.md');
const ARGS = new Set(process.argv.slice(2));
const OFFLINE = ARGS.has('--offline');
const OWNER = 'SUJALSPATEL';

// ---------------------------------------------------------------- helpers
const round1 = (n) => Math.round(n * 10) / 10;
const pts = (arr) => arr.map(([x, y]) => `${round1(x)},${round1(y)}`).join(' ');
const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const hexToRgb = (hex) => {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16));
};
function mix(hex, f, to = '#000000') {
  const a = hexToRgb(hex);
  const b = hexToRgb(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * f).toString(16).padStart(2, '0')).join('');
}
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967295;
}
function today() {
  return new Date().toISOString().slice(0, 10);
}
function writeOut(rel, content) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}
function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------- svg primitives
const poly = (arr, fill, attrs = '') =>
  `<polygon points="${pts(arr)}" fill="${fill}"${attrs ? ' ' + attrs : ''}/>`;
const diamond = (x, y, hw, hd, fill, attrs = '') =>
  poly([[x, y - hd], [x + hw, y], [x, y + hd], [x - hw, y]], fill, attrs);
const circle = (x, y, r, fill, attrs = '') =>
  `<circle cx="${round1(x)}" cy="${round1(y)}" r="${round1(r)}" fill="${fill}"${attrs ? ' ' + attrs : ''}/>`;
const glow = (x, y, r, id, opacity = 1) =>
  `<circle cx="${round1(x)}" cy="${round1(y)}" r="${round1(r)}" fill="url(#${id})" opacity="${opacity}"/>`;

function geom(x, y, hw, hd, h) {
  return {
    x, y, hw, hd, h,
    T: [x, y - h - hd], R: [x + hw, y - h], B: [x, y - h + hd], L: [x - hw, y - h],
    L0: [x - hw, y], B0: [x, y + hd], R0: [x + hw, y],
  };
}
function cuboid(x, y, hw, hd, h, c, attrs = '') {
  const g = geom(x, y, hw, hd, h);
  return (
    `<g${attrs ? ' ' + attrs : ''}>` +
    poly([g.L, g.B, g.B0, g.L0], c.left) +
    poly([g.B, g.R, g.R0, g.B0], c.right) +
    poly([g.T, g.R, g.B, g.L], c.top) +
    `</g>`
  );
}
const facePoint = (g, face, u, v) => {
  const a = face === 'left' ? g.L : g.B;
  const b = face === 'left' ? g.B : g.R;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + v * g.h];
};
const facePatch = (g, face, u, w, v, h, fill, attrs = '') =>
  poly(
    [facePoint(g, face, u, v), facePoint(g, face, u + w, v), facePoint(g, face, u + w, v + h), facePoint(g, face, u, v + h)],
    fill,
    attrs
  );
const PAD = (fill, hw = 64, hd = 32) =>
  diamond(0, 5, hw, hd, 'rgba(0,0,0,0.3)') +
  diamond(0, 0, hw, hd, fill, 'stroke="rgba(0,0,0,0.28)" stroke-width="1.5"');

// ---------------------------------------------------------------- pixel icons
const PAL = {
  k: '#1a1410', w: '#f2ecdf', s: '#8d99a6', S: '#c3ccd6', d: '#3d4753', g: '#38d996',
  b: '#8a5a34', m: '#b07a3f', y: '#f2c14e', r: '#e0524a', R: '#ff9c8c', c: '#7fe8ff',
  C: '#c3cad6', p: '#b07cff', v: '#5b3fa0', V: '#b07cff', t: '#3fa796',
};
const PIXELS = {
  terminal: [
    '............', 'kkkkkkkkkkkk', 'kcccccccccck', 'kkkkkkkkkkkk', 'k..........k', 'k.ww.......k',
    'k..ww......k', 'k...ww.....k', 'k..ww......k', 'k.ww....ww.k', 'k.......ww.k', 'kkkkkkkkkkkk',
  ],
  gear: [
    '....ssss....', '.s..sSSs..s.', '.ss.sSSs.ss.', '..ssssssss..', '.ssSSSSSSss.', '.sSSSkkSSSs.',
    '.sSSSkkSSSs.', '.ssSSSSSSss.', '..ssssssss..', '.ss.sSSs.ss.', '.s..sSSs..s.', '....ssss....',
  ],
  crystal: [
    '.....pp.....', '....pwpp....', '...pwwcpp...', '..pwwccppp..', '.pwwccccppp.', '.pwccccpppp.',
    '..pccccppp..', '...pcccpp...', '....pcpp....', '.....pp.....', '............', '............',
  ],
  chest: [
    '............', '..kkkkkkkk..', '.kmmmmmmmmk.', '.kmmmmmmmmk.', '.kyyyyyyyyk.', '.kkkkkkkkkk.',
    '.kmmmmmmmmk.', '.kmmmyymmmk.', '.kmmmykmmmk.', '.kmmmmmmmmk.', '..kkkkkkkk..', '............',
  ],
  grass: [
    '............', '....gggg....', '...gggggg...', '..gggggggg..', '.gggggggggg.', 'bggggggggggb',
    'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'dddddddddddd', 'dddddddddddd', '............',
  ],
  anvil: [
    '............', '............', '..ssssssss..', '.ssSSSSSSss.', '.ssssssssss.', '....ssss....',
    '....ssss....', '...ssssss...', '...ssssss...', '..ssssssss..', '.ssssssssss.', '............',
  ],
  torch: [
    '............', '.....rr.....', '....rRRr....', '....rRRr....', '.....rr.....', '.....bb.....',
    '.....bb.....', '.....bb.....', '.....bb.....', '....bbbb....', '............', '............',
  ],
  doc: [
    '............', '..wwwwwwww..', '..wkkkkkkw..', '..wwwwwwww..', '..wkkkkkkw..', '..wwwwwwww..',
    '..wkkkkkkw..', '..wwwwwwww..', '..wkkkkkw...', '..wwwwwwww..', '..wwwwwwww..', '............',
  ],
  tower: [
    '.....cc.....', '....cCCc....', '....cCCc....', '.....cc.....', '....CCCC....', '....CwwC....',
    '....CwwC....', '...CCwwCC...', '...CwwwwC...', '..CCwwwwCC..', '..CCCCCCCC..', '............',
  ],
  vault: [
    '............', '..ssssssss..', '.sSSSSSSSSs.', '.sSddddddSs.', '.sSdSSSSdSs.', '.sSdSggSdSs.',
    '.sSdSggSdSs.', '.sSdSSSSdSs.', '.sSddddddSs.', '.sSSSSSSSSs.', '..ssssssss..', '............',
  ],
  house: [
    '............', '....rrrr....', '...rrrrrr...', '..rrrrrrrr..', '.rrrrrrrrrr.', '.rwwwwwwwwr.',
    '.rwyywwyywr.', '.rwwwwwwwwr.', '.rwwwkkwwwr.', '.rwwwkkwwwr.', '.rwwwwwwwwr.', '............',
  ],
  log: [
    '............', '..kkkkkkkk..', '.kmmmmmmmmk.', '.kmmmmmmmmk.', '.kmmbbbbmmk.', '.kmmbbbbmmk.',
    '.kmmmmmmmmk.', '.kmmmmmmmmk.', '.kmmmbbmmmk.', '.kmmmmmmmmk.', '..kkkkkkkk..', '............',
  ],
  stone: [
    '............', '...ssssss...', '..sSSSSSSs..', '.sSSSSSSSSs.', '.sSSddSSSSs.', '.sSdddSSSSs.',
    '.sSSddSSSSs.', '.sSSSSSSSSs.', '.sSSSSSSSSs.', '..sddddddS..', '...ssssss...', '............',
  ],
  portal: [
    '............', '..kkkkkkkk..', '.kvvvvvvvvk.', '.kvVVVVVVvk.', '.kvVVVVVVvk.', '.kvVVVVVVvk.',
    '.kvVVVVVVvk.', '.kvVVVVVVvk.', '.kvvvvvvvvk.', '..kkkkkkkk..', '............', '............',
  ],
  book: [
    '............', '..pppppppp..', '.pwwwwwwwwp.', '.pwyywyywwp.', '.pwwwwwwwwp.', '.pwwwwwwwwp.',
    '.pwyywyywwp.', '.pwwwwwwwwp.', '.pwwwwwwwwp.', '..pppppppp..', '............', '............',
  ],
  beacon: [
    '.....cc.....', '.....cc.....', '.....cc.....', '.....cc.....', '....gGGg....', '...gGGGGg...',
    '..gGGccGGg..', '.gGGGccGGGg.', 'gGGGGGGGGGGg', 'gggggggggggg', 'dddddddddddd', '............',
  ],
};

function pixelRects(map, ox = 0, oy = 0) {
  let out = '';
  for (let y = 0; y < map.length; y++) {
    const row = map[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') { x++; continue; }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      out += `<rect x="${ox + x}" y="${oy + y}" width="${end - x}" height="1" fill="${PAL[ch] || '#fff'}"/>`;
      x = end;
    }
  }
  return out;
}
function iconFile(key, gold = false) {
  const map = PIXELS[key];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" width="56" height="56" shape-rendering="crispEdges" role="img" aria-label="${key} icon">` +
    `<rect x="0.5" y="0.5" width="13" height="13" rx="2.6" fill="#211913" stroke="${gold ? '#d8a94a' : '#3a2a1c'}" stroke-width="${gold ? 0.7 : 1}"/>` +
    pixelRects(map, 1, 1) +
    '</svg>\n'
  );
}
const ICON_BY_SLUG = {
  skimroom: 'torch', shade: 'doc', claribb: 'tower', openbooklm: 'book',
  'lumen-ex': 'vault', 'shell-java': 'terminal', 'sarvam-ai': 'crystal', outpost: 'house',
};

// ---------------------------------------------------------------- buildings
function bSkimroom() {
  let s = PAD('#7a776b');
  s += `<path d="M -52 4 L -30 16 L -8 26 L 20 30 L 46 18" fill="none" stroke="#ff6a5e" stroke-width="3" stroke-linecap="round" opacity=".9"/>`;
  s += circle(46, 18, 5, '#ff8a7e', 'opacity=".9"');
  // glass tank (back-left)
  const tank = geom(-36, -14, 16, 8, 42);
  s += poly([tank.L, tank.B, tank.B0, tank.L0], '#86cbdc', 'fill-opacity=".85"');
  s += poly([tank.B, tank.R, tank.R0, tank.B0], '#4f9bb0', 'fill-opacity=".85"');
  s += poly([tank.T, tank.R, tank.B, tank.L], '#d3f2f8', 'fill-opacity=".92"');
  s += facePatch(tank, 'left', 0.08, 0.84, 0.52, 0.48, '#3fa9c4', 'fill-opacity=".9"');
  s += facePatch(tank, 'right', 0.08, 0.84, 0.52, 0.48, '#2f8aa3', 'fill-opacity=".9"');
  s += cuboid(-36, -56, 18, 9, 6, { top: '#d79a5f', left: '#b37440', right: '#8c572c' });
  // main hall
  const hall = geom(12, 0, 42, 21, 46);
  s += cuboid(12, 0, 42, 21, 46, { top: '#a9b4b8', left: '#748086', right: '#566168' });
  s += facePatch(hall, 'left', 0, 1, 0.32, 0.035, 'rgba(0,0,0,0.18)');
  s += facePatch(hall, 'left', 0, 1, 0.66, 0.035, 'rgba(0,0,0,0.18)');
  s += facePatch(hall, 'right', 0, 1, 0.32, 0.035, 'rgba(0,0,0,0.2)');
  s += facePatch(hall, 'left', 0.14, 0.16, 0.3, 0.26, '#ffd27a');
  s += facePatch(hall, 'left', 0.56, 0.16, 0.3, 0.26, '#ffd27a');
  s += facePatch(hall, 'right', 0.12, 0.14, 0.3, 0.26, '#ffd27a');
  s += facePatch(hall, 'right', 0.46, 0.22, 0.6, 0.4, '#3a2a1a');
  s += facePatch(hall, 'right', 0.49, 0.16, 0.64, 0.3, '#ffcf7a', 'opacity=".85"');
  // copper roof + ridge
  s += cuboid(12, -46, 47, 23.5, 9, { top: '#cf8b52', left: '#a96a3c', right: '#84502c' });
  s += cuboid(12, -55, 21, 10.5, 5, { top: '#e0a36c', left: '#b6764a', right: '#8f5a34' });
  // redstone coil tower
  const tower = geom(32, -14, 13, 7, 58);
  s += cuboid(32, -14, 13, 7, 58, { top: '#e0524a', left: '#a33a34', right: '#7b2a26' });
  s += facePatch(tower, 'right', 0.25, 0.5, 0.35, 0.06, '#ffb0a6');
  s += facePatch(tower, 'right', 0.25, 0.5, 0.62, 0.06, '#ffb0a6');
  s += cuboid(32, -72, 16, 8.5, 7, { top: '#ff9c8c', left: '#e0524a', right: '#b23a34' });
  s += glow(32, -88, 30, 'glowRed');
  s += diamond(32, -88, 6, 6, '#ffe4dc');
  s += diamond(32, -88, 3, 3, '#ffffff');
  // lightning rod
  s += `<line x1="12" y1="-60" x2="12" y2="-112" stroke="#d9ccb0" stroke-width="2.5" stroke-linecap="round"/>`;
  s += circle(12, -114, 4, '#ffe9a8');
  // pipes and piston
  s += cuboid(-34, 6, 8, 5, 16, { top: '#c9803f', left: '#9c5d2f', right: '#734220' });
  s += cuboid(-18, 12, 7, 4, 11, { top: '#c9803f', left: '#9c5d2f', right: '#734220' });
  s += cuboid(36, 6, 10, 5.5, 13, { top: '#b9c2c6', left: '#8b959b', right: '#6a757c' });
  s += diamond(36, -8, 5, 2.8, '#c9d2d6');
  return s;
}

function bShade() {
  let s = PAD('#4e5663');
  s += cuboid(-42, 14, 11, 6, 5, { top: '#efe2c0', left: '#d8c7a0', right: '#bda986' });
  s += cuboid(-40, 21, 10, 5, 4, { top: '#f5ebd0', left: '#e0d1ac', right: '#c4b08c' });
  // side towers
  for (const tx of [-40, 40]) {
    const ty = -8;
    const g = geom(tx, ty, 13, 7, 52);
    s += cuboid(tx, ty, 13, 7, 52, { top: '#66717f', left: '#414b59', right: '#2f3743' });
    s += facePatch(g, 'right', 0.3, 0.4, 0.3, 0.14, '#ffb85c');
    s += facePatch(g, 'left', 0.3, 0.4, 0.3, 0.14, '#ffb85c');
    s += cuboid(tx, ty - 52, 15, 8, 6, { top: '#4d5766', left: '#3a4350', right: '#2b323d' });
    s += cuboid(tx - 8, ty - 58, 5, 2.5, 4, { top: '#5d6878', left: '#465060', right: '#343c48' });
    s += cuboid(tx + 5, ty - 58, 5, 2.5, 4, { top: '#5d6878', left: '#465060', right: '#343c48' });
  }
  // main keep
  const keep = geom(0, 0, 34, 17, 64);
  s += cuboid(0, 0, 34, 17, 64, { top: '#5d6878', left: '#3e4856', right: '#2e3641' });
  for (const mx of [-24, -8, 8, 24]) {
    s += cuboid(mx, -64, 5, 2.6, 7, { top: '#6a7687', left: '#49535f', right: '#353d49' });
  }
  s += facePatch(keep, 'left', 0.1, 0.07, 0.14, 0.42, '#b4503a');
  s += facePatch(keep, 'left', 0.84, 0.07, 0.14, 0.42, '#b4503a');
  s += facePatch(keep, 'right', 0.08, 0.07, 0.14, 0.42, '#b4503a');
  s += facePatch(keep, 'right', 0.4, 0.2, 0.58, 0.42, '#231a12');
  s += facePatch(keep, 'right', 0.43, 0.14, 0.62, 0.32, '#ffb85c', 'opacity=".9"');
  s += `<line x1="23" y1="-8" x2="23" y2="20" stroke="#231a12" stroke-width="1.6"/>`;
  s += facePatch(keep, 'left', 0.3, 0.14, 0.26, 0.16, '#ffb85c');
  s += facePatch(keep, 'left', 0.6, 0.14, 0.26, 0.16, '#ffb85c');
  // watchtower + scanner lens
  s += cuboid(0, -64, 16, 8, 26, { top: '#687486', left: '#465060', right: '#333c49' });
  s += cuboid(0, -90, 19, 9.5, 6, { top: '#7a8798', left: '#566172', right: '#3f4857' });
  s += `<polygon points="-5,-100 5,-100 18,-178 -18,-178" fill="url(#beamCyan)" opacity=".55"/>`;
  s += glow(0, -102, 30, 'glowCyan');
  s += diamond(0, -102, 9, 9, '#8fe9ff');
  s += diamond(0, -102, 4.5, 4.5, '#e6fbff');
  // crates + loose pages
  s += cuboid(34, 14, 10, 5.5, 11, { top: '#b98756', left: '#8f6238', right: '#6c4927' });
  s += cuboid(44, 8, 8, 4.5, 8, { top: '#c49364', left: '#96693e', right: '#704d2b' });
  for (const [px, py] of [[-18, 24], [-8, 28], [16, 28], [-2, 18]]) {
    s += poly([[px - 6, py], [px + 4, py - 3], [px + 9, py + 1], [px - 1, py + 4]], '#f2e7c8', 'fill-opacity=".9"');
  }
  return s;
}

function bClaribb() {
  let s = PAD('#5d6878');
  s += cuboid(0, 0, 46, 23, 14, { top: '#cfd6e2', left: '#a9b3c2', right: '#8a95a6' });
  s += cuboid(0, -14, 40, 20, 4, { top: '#e6c15c', left: '#c19c3e', right: '#9a7a2e' });
  const shaft = geom(0, -18, 30, 15, 72);
  s += cuboid(0, -18, 30, 15, 72, { top: '#d9dee7', left: '#b3bdcc', right: '#919cb0' });
  s += facePatch(shaft, 'left', 0.12, 0.56, 0.14, 0.05, '#4a72d8');
  s += facePatch(shaft, 'right', 0.12, 0.56, 0.14, 0.05, '#3a5fc0');
  s += facePatch(shaft, 'left', 0.22, 0.1, 0.28, 0.16, '#7fe8ff');
  s += facePatch(shaft, 'left', 0.62, 0.1, 0.28, 0.16, '#7fe8ff');
  s += facePatch(shaft, 'right', 0.22, 0.1, 0.28, 0.16, '#7fe8ff');
  s += facePatch(shaft, 'right', 0.62, 0.1, 0.28, 0.16, '#7fe8ff');
  s += facePatch(shaft, 'left', 0.14, 0.6, 0.62, 0.05, '#4a72d8');
  s += facePatch(shaft, 'right', 0.12, 0.6, 0.62, 0.05, '#3a5fc0');
  const upper = geom(0, -90, 22, 11, 48);
  s += cuboid(0, -90, 22, 11, 48, { top: '#e3e8f0', left: '#bcc5d4', right: '#9aa5b8' });
  s += facePatch(upper, 'left', 0.3, 0.14, 0.16, 0.2, '#7fe8ff');
  s += facePatch(upper, 'right', 0.46, 0.14, 0.16, 0.2, '#7fe8ff');
  s += facePatch(upper, 'right', 0.25, 0.55, 0.56, 0.06, '#4a72d8');
  s += cuboid(0, -138, 28, 14, 10, { top: '#4a72d8', left: '#3557b3', right: '#27418c' });
  s += cuboid(0, -148, 16, 8, 18, { top: '#c8ecff', left: '#7fd0f0', right: '#4fa8cf' });
  s += `<path d="M -20 -166 Q -20 -196 0 -200 Q 20 -196 20 -166 Z" fill="#c7d2e4"/>`;
  s += `<path d="M 0 -200 Q 20 -196 20 -166 L 0 -166 Z" fill="#aab6ca"/>`;
  s += circle(0, -196, 3.5, '#e6c15c');
  s += `<polygon points="-5,-198 5,-198 16,-276 -16,-276" fill="url(#beamCyan)" opacity=".5"/>`;
  s += glow(0, -198, 30, 'glowCyan');
  s += diamond(0, -198, 6.5, 6.5, '#e6fbff');
  s += `<ellipse cx="0" cy="-108" rx="62" ry="20" fill="none" stroke="#7fe8ff" stroke-width="1.6" stroke-dasharray="4 6" opacity=".65"/>`;
  for (const [ox, oy, col, gid] of [[-54, -116, '#b07cff', 'glowViolet'], [58, -96, '#7fe8ff', 'glowCyan'], [26, -82, '#e6c15c', 'glowGold']]) {
    s += glow(ox, oy, 16, gid);
    s += diamond(ox, oy, 5, 5, col);
    s += diamond(ox, oy, 2, 2, '#ffffff');
  }
  return s;
}

function bOpenbookLM() {
  let s = PAD('#8a7b5e');
  const hall = geom(0, -4, 52, 26, 46);
  s += cuboid(0, -4, 52, 26, 46, { top: '#e3d1aa', left: '#c9b58b', right: '#ab9871' });
  const books = ['#b4503a', '#3f7d7a', '#e3b94f', '#4a72d8', '#8a5ae0', '#c9803f', '#3fbf7f'];
  for (const v of [0.16, 0.42]) {
    s += facePatch(hall, 'left', 0.06, 0.88, v, 0.2, '#5e412a');
    for (let i = 0; i < 7; i++) {
      s += facePatch(hall, 'left', 0.09 + i * 0.12, 0.07, v + 0.03, 0.14, books[(i + (v > 0.3 ? 3 : 0)) % books.length]);
    }
  }
  s += facePatch(hall, 'right', 0.38, 0.24, 0.56, 0.44, '#3b2a18');
  s += facePatch(hall, 'right', 0.41, 0.18, 0.62, 0.34, '#ffcf7a', 'opacity=".9"');
  s += facePatch(hall, 'right', 0.43, 0.14, 0.22, 0.18, '#7fe8ff');
  s += facePatch(hall, 'left', 0.36, 0.12, 0.72, 0.12, '#ffd27a');
  s += facePatch(hall, 'left', 0.52, 0.12, 0.72, 0.12, '#ffd27a');
  // roof
  s += cuboid(0, -50, 58, 29, 11, { top: '#b0584a', left: '#8f4338', right: '#6f3329' });
  s += cuboid(0, -61, 58, 2.6, 3, { top: '#e6c15c', left: '#c19c3e', right: '#9a7a2e' });
  // open book sculpture
  s += cuboid(0, -64, 20, 10, 5, { top: '#e6c15c', left: '#c19c3e', right: '#9a7a2e' });
  s += poly([[-22, -74], [0, -66], [0, -90], [-16, -97]], '#f7f0de', 'stroke="#d8caa8" stroke-width="1"');
  s += poly([[0, -66], [22, -74], [16, -97], [0, -90]], '#e9dfc7', 'stroke="#cbbb98" stroke-width="1"');
  s += poly([[-22, -74], [-25, -70], [-3, -62], [0, -66]], '#8f4338');
  s += poly([[0, -66], [3, -62], [25, -70], [22, -74]], '#74352c');
  s += `<polyline points="-16,-92 -4,-87" stroke="#b7a685" stroke-width="1.4"/><polyline points="-16,-87 -6,-82" stroke="#b7a685" stroke-width="1.4"/>`;
  s += `<polyline points="6,-88 16,-93" stroke="#a8977a" stroke-width="1.4"/><polyline points="7,-83 15,-87" stroke="#a8977a" stroke-width="1.4"/>`;
  // colonnade
  for (const u of [0.16, 0.36, 0.56, 0.76]) {
    const bx = u * 52;
    const by = 22 - u * 26 + 4;
    s += cuboid(bx, by, 4.5, 3, 42, { top: '#f0e4c8', left: '#d6c5a0', right: '#b8a57f' });
    s += cuboid(bx, by - 42, 6, 4, 4, { top: '#f5ead2', left: '#dccba8', right: '#bfac86' });
  }
  s += cuboid(26, 28, 20, 10, 5, { top: '#d8c7a0', left: '#b9a67f', right: '#9b8864' });
  s += cuboid(26, 34, 15, 7.5, 4, { top: '#e2d2ad', left: '#c2af88', right: '#a4916c' });
  s += glow(-18, 18, 14, 'glowAmber');
  s += circle(-18, 16, 3, '#ffe2a8');
  return s;
}

function bLumenEx() {
  let s = PAD('#2c2746');
  s += cuboid(-42, 8, 9, 5, 28, { top: '#3b3358', left: '#2a2442', right: '#1e1932' });
  s += cuboid(42, 8, 9, 5, 28, { top: '#3b3358', left: '#2a2442', right: '#1e1932' });
  const vault = geom(0, -2, 46, 23, 52);
  s += cuboid(0, -2, 46, 23, 52, { top: '#97a3b0', left: '#6f7c8a', right: '#525e6c' });
  for (const v of [0.1, 0.82]) {
    s += facePatch(vault, 'left', 0, 1, v, 0.08, '#b9c4cf');
    s += facePatch(vault, 'right', 0, 1, v, 0.08, '#8d99a6');
  }
  s += facePatch(vault, 'left', 0.0, 0.06, 0, 1, '#aab5c1');
  s += facePatch(vault, 'right', 0.94, 0.06, 0, 1, '#7c8895');
  s += cuboid(0, -54, 49, 24.5, 6, { top: '#a9b4c0', left: '#7f8b99', right: '#5f6b79' });
  // vault door
  const [dx, dy] = facePoint(vault, 'right', 0.5, 0.5);
  s += circle(dx, dy, 19, '#d7dfe7', 'stroke="#39424d" stroke-width="2"');
  s += circle(dx, dy, 14, '#8c98a6');
  s += circle(dx, dy, 9, '#4d5966');
  s += `<line x1="${round1(dx - 17)}" y1="${round1(dy)}" x2="${round1(dx + 17)}" y2="${round1(dy)}" stroke="#39424d" stroke-width="2.5"/>`;
  s += `<line x1="${round1(dx)}" y1="${round1(dy - 17)}" x2="${round1(dx)}" y2="${round1(dy + 17)}" stroke="#39424d" stroke-width="2.5"/>`;
  s += glow(dx, dy, 16, 'glowGreen');
  s += circle(dx, dy, 4.5, '#3fe0a0');
  s += circle(dx - 1.5, dy - 1.5, 1.6, '#d9fff1');
  // roof crystals
  for (const [cx, cy] of [[-32, -72], [32, -72]]) {
    s += glow(cx, cy, 18, 'glowGreen');
    s += diamond(cx, cy, 5.5, 8, '#38d996');
    s += diamond(cx - 1.5, cy - 2, 2, 3, '#c9ffe9');
  }
  s += glow(-52, 16, 14, 'glowGreen');
  s += circle(-52, 16, 3, '#c9ffe9');
  // iron fence
  for (const [fx, fy] of [[-26, 28], [-16, 33], [-6, 38]]) {
    s += cuboid(fx, fy, 2.6, 1.5, 17, { top: '#c3ccd6', left: '#8d99a6', right: '#66727f' });
  }
  s += `<line x1="-27" y1="12" x2="-7" y2="24" stroke="#8d99a6" stroke-width="2"/><line x1="-27" y1="19" x2="-7" y2="31" stroke="#8d99a6" stroke-width="2"/>`;
  return s;
}

function bShellJava() {
  let s = PAD('#6f6d64');
  // mossy rock hill
  s += cuboid(-12, -16, 52, 25, 26, { top: '#7fae5a', left: '#6c736d', right: '#545b56' });
  s += cuboid(-18, -42, 34, 16, 30, { top: '#86b45f', left: '#727972', right: '#5a615c' });
  s += cuboid(24, -32, 20, 10, 20, { top: '#7aa856', left: '#676e68', right: '#505752' });
  // chimney + smoke
  s += cuboid(6, -72, 6, 3.5, 18, { top: '#8f969c', left: '#6c7379', right: '#535a60' });
  for (const [sx, sy, sr] of [[6, -98, 6], [13, -108, 8], [6, -120, 7]]) {
    s += circle(sx, sy, sr, '#d8d2c6', 'opacity=".35"');
  }
  // mine opening
  s += poly([[-20, 16], [-20, -14], [12, -22], [12, 10]], '#231810');
  s += poly([[-16, 14], [-16, -10], [8, -17], [8, 6]], '#ffb055', 'opacity=".55"');
  s += poly([[-11, 14], [-11, -4], [4, -8], [4, 8]], '#2a1c12', 'opacity=".65"');
  // wooden support frame
  s += cuboid(-24, 14, 6, 4, 42, { top: '#a8763f', left: '#8a5a34', right: '#6b4527' });
  s += cuboid(14, 14, 6, 4, 42, { top: '#a8763f', left: '#8a5a34', right: '#6b4527' });
  s += cuboid(-5, -26, 29, 6, 9, { top: '#b98449', left: '#96653a', right: '#754c29' });
  s += glow(-8, -8, 16, 'glowAmber');
  s += circle(-8, -8, 3.5, '#ffe0a0');
  // rails + cart
  for (let t = 0; t < 5; t++) {
    const sx = -4 + t * 8;
    const sy = 20 + t * 5;
    s += poly([[sx - 6, sy], [sx + 2, sy - 4], [sx + 8, sy + 1], [sx, sy + 5]], '#8a5a34');
  }
  s += `<line x1="-2" y1="20" x2="34" y2="38" stroke="#cfd3d8" stroke-width="2.2"/>`;
  s += `<line x1="4" y1="26" x2="40" y2="44" stroke="#cfd3d8" stroke-width="2.2"/>`;
  s += cuboid(34, 32, 8, 4.5, 8, { top: '#4a525c', left: '#8d99a6', right: '#6b7784' });
  s += diamond(34, 24, 5, 2.8, '#e6c15c');
  // gears on the rock face
  s += circle(34, -14, 9, '#b7c0c9', 'stroke="#5b6470" stroke-width="2"');
  s += circle(34, -14, 3.5, '#5b6470');
  s += circle(46, -2, 6, '#aeb7c0', 'stroke="#5b6470" stroke-width="2"');
  s += circle(46, -2, 2.4, '#5b6470');
  // crane
  s += cuboid(42, 22, 4, 2.5, 46, { top: '#a8763f', left: '#8a5a34', right: '#6b4527' });
  s += `<line x1="42" y1="-24" x2="14" y2="-40" stroke="#b98449" stroke-width="5" stroke-linecap="round"/>`;
  s += `<line x1="20" y1="-36" x2="20" y2="-10" stroke="#cfc4a8" stroke-width="1.5"/>`;
  s += cuboid(20, -12, 4, 2.2, 5, { top: '#c3ccd6', left: '#8d99a6', right: '#66727f' });
  return s;
}

function bSarvam() {
  let s = diamond(0, 8, 62, 31, 'rgba(0,0,0,0.3)');
  s += diamond(0, 0, 60, 30, '#2b2547', 'stroke="#4fd1c5" stroke-width="2"');
  s += diamond(0, 0, 50, 25, '#3a3260');
  s += `<ellipse cx="0" cy="0" rx="40" ry="20" fill="none" stroke="#7fe8ff" stroke-width="1.4" stroke-dasharray="3 5" opacity=".6"/>`;
  s += cuboid(0, 2, 36, 18, 10, { top: '#3fa796', left: '#2e7f73', right: '#215f56' });
  s += cuboid(0, -8, 26, 13, 8, { top: '#4a9f93', left: '#357f75', right: '#266057' });
  s += cuboid(-42, 6, 9, 5, 18, { top: '#3b3358', left: '#2a2442', right: '#1e1932' });
  s += cuboid(42, 6, 9, 5, 18, { top: '#3b3358', left: '#2a2442', right: '#1e1932' });
  s += cuboid(0, -16, 15, 8, 24, { top: '#3b3358', left: '#2a2442', right: '#1e1932' });
  s += cuboid(0, -40, 22, 11, 7, { top: '#e6c15c', left: '#c19c3e', right: '#9a7a2e' });
  // spell book
  s += poly([[-11, -54], [-1, -49], [-1, -60], [-8, -64]], '#f4ecdc');
  s += poly([[-1, -49], [11, -54], [8, -64], [-1, -60]], '#e7dcc4');
  s += circle(-5, -57, 1.2, '#8a5ae0') + circle(4, -57, 1.2, '#8a5ae0');
  // side crystals
  for (const [cx, cy, col, gid] of [[-42, -16, '#ff9ad5', 'glowViolet'], [42, -16, '#7fe8ff', 'glowCyan']]) {
    s += glow(cx, cy, 18, gid);
    s += poly([[cx, cy - 12], [cx + 6, cy], [cx, cy + 10], [cx - 6, cy]], col);
    s += poly([[cx, cy - 12], [cx, cy + 10], [cx - 6, cy]], 'rgba(255,255,255,0.35)');
  }
  // levitating crystal
  s += `<polygon points="-6,-96 6,-96 18,-180 -18,-180" fill="url(#beamViolet)" opacity=".5"/>`;
  s += glow(0, -100, 34, 'glowViolet');
  s += `<ellipse cx="0" cy="-100" rx="44" ry="14" fill="none" stroke="#7fe8ff" stroke-width="1.6" stroke-dasharray="5 6" opacity=".7"/>`;
  s += poly([[0, -126], [12, -100], [0, -74], [-12, -100]], '#b07cff');
  s += poly([[0, -126], [0, -74], [-12, -100]], '#8a5ae0');
  s += poly([[0, -126], [5, -112], [0, -100], [-3, -112]], '#e2d2ff', 'opacity=".8"');
  s += diamond(0, -100, 3, 3, '#ffffff');
  // orbiting runes
  for (const [rx, ry, col, gid] of [[-40, -104, '#e6c15c', 'glowGold'], [38, -90, '#7fe8ff', 'glowCyan'], [22, -130, '#ff9ad5', 'glowViolet'], [-28, -128, '#7fe8ff', 'glowCyan']]) {
    s += glow(rx, ry, 10, gid);
    s += diamond(rx, ry, 4.5, 4.5, col);
  }
  for (const [px, py] of [[-20, -66], [18, -62], [-48, -34], [52, -40], [24, 26], [-26, 26]]) {
    s += circle(px, py, 1.8, '#e6fbff', 'opacity=".9"');
  }
  return s;
}

function bCottage(p) {
  const a = p.accent || '#3fbf7f';
  let s = PAD('#78735f');
  const body = geom(0, 0, 34, 17, 34);
  s += cuboid(0, 0, 34, 17, 34, { top: '#d8c8a8', left: '#b39a78', right: '#8f7a5c' });
  s += cuboid(0, -34, 40, 20, 11, { top: a, left: mix(a, 0.68), right: mix(a, 0.48) });
  s += facePatch(body, 'left', 0.22, 0.2, 0.3, 0.28, '#ffd27a');
  s += facePatch(body, 'right', 0.36, 0.28, 0.52, 0.48, '#4a3420');
  s += facePatch(body, 'right', 0.4, 0.2, 0.58, 0.34, '#ffcf7a', 'opacity=".85"');
  s += `<line x1="14" y1="-45" x2="14" y2="-84" stroke="#d9ccb0" stroke-width="2.5" stroke-linecap="round"/>`;
  s += poly([[14, -84], [42, -78], [14, -68]], a, 'stroke="rgba(0,0,0,0.25)"');
  const initial = (p.name || '?').trim().charAt(0).toUpperCase();
  s += `<text x="21" y="-74" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="14" font-weight="700" fill="#ffffff">${esc(initial)}</text>`;
  return s;
}

function bSpawn() {
  let s = diamond(0, 5, 46, 23, 'rgba(0,0,0,0.3)');
  s += diamond(0, 0, 46, 23, '#a09a88', 'stroke="rgba(0,0,0,0.28)" stroke-width="1.5"');
  s += diamond(0, 0, 34, 17, '#aca594');
  s += `<line x1="-14" y1="-2" x2="-14" y2="-66" stroke="#8a5a34" stroke-width="5" stroke-linecap="round"/>`;
  s += poly([[-14, -66], [18, -58], [-14, -46]], '#38d996', 'stroke="rgba(0,0,0,0.25)"');
  s += glow(-14, -74, 20, 'glowGreen');
  s += diamond(-14, -74, 5, 5, '#c9ffe9');
  s += cuboid(-2, 14, 10, 5, 4, { top: '#6b4527', left: '#523420', right: '#3b2517' });
  s += cuboid(8, 10, 8, 4, 4, { top: '#7a5130', left: '#5c3b22', right: '#422a18' });
  s += glow(2, 0, 22, 'glowWarm');
  s += poly([[2, 2], [-6, 4], [-1, 2], [0, -12], [4, 2], [9, 5]], '#ff9a3c');
  s += poly([[1, 2], [-2, 3], [1, -6], [4, 3]], '#ffe27a');
  s += cuboid(24, 12, 8, 4.5, 9, { top: '#b07a3f', left: '#8f6238', right: '#6c4927' });
  s += diamond(24, 3, 2, 1.3, '#f2c14e');
  return s;
}

const BUILDINGS = {
  'redstone-lab': bSkimroom,
  'document-fortress': bShade,
  'research-tower': bClaribb,
  'grand-library': bOpenbookLM,
  'secure-vault': bLumenEx,
  'underground-workshop': bShellJava,
  'enchanting-lab': bSarvam,
  outpost: bCottage,
};

function treeSvg(kind, x, y, r) {
  const sc = Math.round((0.85 + r * 0.3) * 100) / 100;
  let t = `<g transform="translate(${round1(x)},${round1(y)})">`;
  t += `<ellipse cx="0" cy="4" rx="${round1(16 * sc)}" ry="${round1(6 * sc)}" fill="rgba(0,0,0,0.22)"/>`;
  t += `<g transform="scale(${sc})">`;
  if (kind === 'oak') {
    t += cuboid(0, 2, 4, 2.5, 20, { top: '#8a5a34', left: '#6f4728', right: '#57361e' });
    t += cuboid(0, -18, 20, 11, 16, { top: '#5aa64e', left: '#3f8740', right: '#2f6b35' });
    t += cuboid(-6, -32, 14, 8, 12, { top: '#6cb453', left: '#4c9a48', right: '#3a7f3e' });
    t += cuboid(8, -26, 9, 6, 9, { top: '#63ad4f', left: '#458f43', right: '#337239' });
  } else {
    t += cuboid(0, 2, 3.5, 2.2, 16, { top: '#7a5130', left: '#5c3b22', right: '#422a18' });
    t += cuboid(0, -12, 15, 8.5, 12, { top: '#3f7f57', left: '#2f6647', right: '#234f37' });
    t += cuboid(0, -23, 11, 6.5, 11, { top: '#4a8f62', left: '#357151', right: '#27583e' });
    t += cuboid(0, -33, 7, 4.5, 10, { top: '#56a070', left: '#3c815c', right: '#2c6447' });
  }
  t += '</g></g>';
  return t;
}

// ---------------------------------------------------------------- overworld map
function buildOverworld(cfg, projects) {
  const W = 1280, H = 960, OX = 640, OY = 150, HW = 44, HH = 22, N = 19;
  const SP = cfg.spawnTile || [9, 9];
  const tx = (gx, gy) => OX + (gx - gy) * HW;
  const ty = (gx, gy) => OY + (gx + gy) * HH;
  const keyOf = (gx, gy) => `${gx},${gy}`;

  const RIVER = [
    [2, 8], [2, 9], [3, 10], [3, 11], [3, 12], [4, 13], [4, 14], [5, 15], [5, 16], [6, 17],
  ];
  const riverSet = new Set(RIVER.map(([x, y]) => keyOf(x, y)));
  const inside = (gx, gy) => {
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return false;
    const dx = gx - 9, dy = gy - 9;
    return dx * dx + dy * dy <= 67.6 + (hash2(gx + 31, gy + 17) - 0.5) * 2.2;
  };
  const isLand = (gx, gy) => inside(gx, gy) && !riverSet.has(keyOf(gx, gy));

  // reserved tiles (no decor around buildings and spawn)
  const reserved = new Set();
  const anchors = [{ tile: SP, spawn: true }, ...projects.filter((p) => p.tile).map((p) => ({ tile: p.tile }))];
  for (const a of anchors) {
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) reserved.add(keyOf(a.tile[0] + dx, a.tile[1] + dy));
  }

  // paths from spawn to every anchor
  const pathTiles = new Set();
  const walk = (to) => {
    let [x, y] = SP;
    const gyFirst = to[1] >= 11;
    const push = () => pathTiles.add(keyOf(x, y));
    if (gyFirst) {
      while (y !== to[1]) { y += Math.sign(to[1] - y); push(); }
      while (x !== to[0]) { x += Math.sign(to[0] - x); push(); }
    } else {
      while (x !== to[0]) { x += Math.sign(to[0] - x); push(); }
      while (y !== to[1]) { y += Math.sign(to[1] - y); push(); }
    }
  };
  for (const p of projects) if (p.tile) walk(p.tile);

  const stoneD2 = (gx, gy) => (gx - 6.5) ** 2 + (gy - 12) ** 2;
  const typeCache = new Map();
  function tileType(gx, gy) {
    const k = keyOf(gx, gy);
    if (typeCache.has(k)) return typeCache.get(k);
    let t = null;
    if (inside(gx, gy)) {
      if (riverSet.has(k)) t = pathTiles.has(k) ? 'bridge' : 'water';
      else if (pathTiles.has(k)) t = 'path';
      else {
        const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(
          ([dx, dy]) => riverSet.has(keyOf(gx + dx, gy + dy)) || !inside(gx + dx, gy + dy)
        );
        if (nearWater) t = 'sand';
        else if (stoneD2(gx, gy) <= 10.5 + hash2(gx, gy) * 1.2) t = 'stone';
        else if (Math.max(Math.abs(gx - SP[0]), Math.abs(gy - SP[1])) <= 1) t = 'plaza';
        else t = 'grass';
      }
    }
    typeCache.set(k, t);
    return t;
  }

  const TOP = {
    grass: ['#63a94b', '#6cb453', '#5d9f46', '#70b957', '#66ad4e'],
    path: ['#b08a55', '#a9834f', '#b8925d'],
    sand: ['#d9c58a', '#d2bd80', '#dfcb92'],
    stone: ['#8a9096', '#82888e', '#91979c'],
    plaza: ['#a39d8c', '#9c9685'],
    water: ['#2f86a8', '#2b7fa0', '#328bab'],
  };
  const SIDE = {
    grass: ['#6f5236', '#58412b'], path: ['#7d5c38', '#654a2c'], sand: ['#b09c66', '#948254'],
    stone: ['#646b71', '#4e545a'], plaza: ['#7a7567', '#635f53'],
  };
  const LIP = {
    grass: ['#4f8b3c', '#3f7331'], path: ['#c79f66', '#a9834f'], sand: ['#ead7a0', '#cdb982'],
    stone: ['#a4abb1', '#878e94'], plaza: ['#b7b09d', '#9c9685'],
  };

  let terrain = '';
  const tileList = [];
  for (let gx = 0; gx < N; gx++) for (let gy = 0; gy < N; gy++) tileList.push([gx, gy]);
  tileList.sort((a, b) => a[0] + a[1] - (b[0] + b[1]) || a[0] - b[0]);

  for (const [gx, gy] of tileList) {
    const t = tileType(gx, gy);
    if (!t) continue;
    const x = tx(gx, gy);
    const y = ty(gx, gy);
    const h = hash2(gx * 7 + 3, gy * 5 + 11);

    if (t === 'water' || t === 'bridge') {
      const wy = y + 5;
      terrain += diamond(x, wy, HW, HH, t === 'bridge' ? '#2f86a8' : TOP.water[Math.floor(h * TOP.water.length)]);
      if (t === 'water') {
        if (h > 0.45) {
          terrain += `<path d="M ${round1(x - 12)} ${round1(wy)} q 5 -3 10 0 q 5 3 10 0" stroke="#8fd6e8" stroke-width="1.6" fill="none" opacity=".5"/>`;
        }
        if (h > 0.9) terrain += circle(x + 14, wy + 6, 4, '#4f9a5e', 'opacity=".85"');
      } else {
        const deck = y - 2;
        terrain += diamond(x, deck, HW - 3, HH - 1.5, '#a8763f', 'stroke="#6b4527" stroke-width="1.5"');
        terrain += `<line x1="${x - 38}" y1="${deck}" x2="${x + 38}" y2="${deck}" stroke="#7a5130" stroke-width="1.4" opacity=".7"/>`;
        terrain += `<line x1="${x}" y1="${deck - 19}" x2="${x}" y2="${deck + 19}" stroke="#7a5130" stroke-width="1.4" opacity=".7"/>`;
      }
      continue;
    }

    // cliffs on visible front edges
    const swMissing = !isLand(gx, gy + 1);
    const seMissing = !isLand(gx + 1, gy);
    const colors = SIDE[t] || SIDE.grass;
    const lips = LIP[t] || LIP.grass;
    if (swMissing || seMissing) {
      const swWater = riverSet.has(keyOf(gx, gy + 1));
      const seWater = riverSet.has(keyOf(gx + 1, gy));
      if (swMissing) {
        const d = swWater ? 8 : 13;
        terrain += poly([[x - HW, y], [x, y + HH], [x, y + HH + d], [x - HW, y + d]], colors[1]);
        if (!swWater) terrain += poly([[x - HW, y], [x, y + HH], [x, y + HH + 4], [x - HW, y + 4]], lips[1]);
      }
      if (seMissing) {
        const d = seWater ? 8 : 13;
        terrain += poly([[x, y + HH], [x + HW, y], [x + HW, y + d], [x, y + HH + d]], colors[0]);
        if (!seWater) terrain += poly([[x, y + HH], [x + HW, y], [x + HW, y + 4], [x, y + HH + 4]], lips[0]);
      }
    }

    const top = (TOP[t] || TOP.grass)[Math.floor(h * (TOP[t] || TOP.grass).length)];
    terrain += diamond(x, y, HW, HH, top, 'stroke="rgba(0,0,0,0.08)" stroke-width="1"');

    // surface detail
    const r = hash2(gx * 3 + 1, gy * 5 + 2);
    if (t === 'grass') {
      if (r < 0.09) {
        const fc = ['#ff6b6b', '#ffd94a', '#f4f0e6', '#ff9ad5'][Math.floor(r * 40) % 4];
        terrain += circle(x - 8, y + 2, 2.2, fc) + circle(x + 2, y - 3, 2.2, fc) + circle(x + 9, y + 4, 2.2, fc);
      } else if (r < 0.22) {
        terrain += `<path d="M ${x - 6} ${y + 4} l -2 -6 M ${x - 1} ${y + 2} l 0 -7 M ${x + 5} ${y + 4} l 2 -6" stroke="#3f7f37" stroke-width="1.6" fill="none" opacity=".8"/>`;
      } else if (r > 0.93) {
        terrain += diamond(x, y, HW * 0.92, HH * 0.92, 'rgba(255,255,255,0.05)');
      }
    } else if (t === 'stone') {
      if (r < 0.5) {
        terrain += poly([[x - 14, y + 2], [x - 6, y - 4], [x + 6, y - 2], [x + 2, y + 5]], '#767c82', 'opacity=".7"');
      }
      if (r > 0.8) {
        terrain += diamond(x + 10, y + 5, 7, 4, '#a2a9af', 'stroke="#6b7278" stroke-width="1"');
      }
    } else if (t === 'sand') {
      terrain += circle(x - 10, y + 2, 1.5, '#b79f6a', 'opacity=".7"') + circle(x + 8, y - 3, 1.5, '#ecdcb0', 'opacity=".8"');
    } else if (t === 'path') {
      terrain += circle(x - 6, y + 1, 1.6, '#8f6e42', 'opacity=".6"') + circle(x + 7, y + 4, 1.6, '#c9a570', 'opacity=".7"');
    } else if (t === 'plaza') {
      terrain += `<path d="M ${x - 22} ${y} L ${x} ${y - 11} M ${x + 22} ${y} L ${x} ${y + 11}" stroke="rgba(0,0,0,0.12)" stroke-width="1.2"/>`;
    }
  }

  // entities (trees + buildings + spawn) sorted by depth
  const entities = [];
  for (let gx = 0; gx < N; gx++) {
    for (let gy = 0; gy < N; gy++) {
      if (tileType(gx, gy) !== 'grass') continue;
      const k = keyOf(gx, gy);
      if (pathTiles.has(k) || reserved.has(k)) continue;
      const r = hash2(gx + 7, gy + 11);
      if (r < 0.17) {
        const kind = gx + gy < 14 || r < 0.07 ? 'pine' : 'oak';
        entities.push({ depth: gx + gy, x: tx(gx, gy), svg: treeSvg(kind, tx(gx, gy), ty(gx, gy), hash2(gx, gy + 3)) });
      }
    }
  }
  for (const p of projects) {
    if (!p.tile) continue;
    const fn = BUILDINGS[p.structure] || BUILDINGS.outpost;
    const x = tx(p.tile[0], p.tile[1]);
    const y = ty(p.tile[0], p.tile[1]);
    entities.push({ depth: p.tile[0] + p.tile[1], x, svg: `<g transform="translate(${round1(x)},${round1(y)})">${fn(p)}</g>` });
  }
  {
    const x = tx(SP[0], SP[1]);
    const y = ty(SP[0], SP[1]);
    entities.push({ depth: SP[0] + SP[1], x, svg: `<g transform="translate(${round1(x)},${round1(y)})">${bSpawn()}</g>` });
  }
  entities.sort((a, b) => a.depth - b.depth || a.x - b.x);
  let actors = '';
  for (const e of entities) actors += e.svg;

  // labels (always on top)
  function mapLabel(x, y, name, sub, accent) {
    const nm = name.toUpperCase();
    const w = Math.max(nm.length * 12.6, sub.length * 7.1) + 64;
    const h = 46;
    let s = `<g transform="translate(${round1(x)},${round1(y)})">`;
    s += `<rect x="${round1(-w / 2)}" y="${-h / 2 + 3}" width="${round1(w)}" height="${h}" rx="9" fill="rgba(0,0,0,0.35)"/>`;
    s += `<rect x="${round1(-w / 2)}" y="${-h / 2}" width="${round1(w)}" height="${h}" rx="9" fill="#1b1410" stroke="${accent}" stroke-width="1.8" stroke-opacity=".85"/>`;
    s += diamond(-w / 2 + 20, 0, 7, 7, accent);
    s += `<text x="${round1(-w / 2 + 36)}" y="-3" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="19" font-weight="700" letter-spacing="0.8" fill="#f7efe0">${esc(nm)}</text>`;
    s += `<text x="${round1(-w / 2 + 36)}" y="14" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="12.5" fill="#cbbfae">${esc(sub)}</text>`;
    s += '</g>';
    return s;
  }
  let labels = '';
  for (const p of projects) {
    if (!p.tile) continue;
    const [dx, dy] = p.labelOffset || [0, 74];
    labels += mapLabel(tx(p.tile[0], p.tile[1]) + dx, ty(p.tile[0], p.tile[1]) + dy, p.name, p.concept, p.accent || '#d8a94a');
  }
  labels += mapLabel(tx(SP[0], SP[1]), ty(SP[0], SP[1]) + 60, 'Spawn Point', 'Sujal · start here', '#38d996');

  // ocean waves
  let waves = '';
  for (let i = 0; i < 46; i++) {
    const x = 60 + hash2(i, 5) * 1160;
    const y = 130 + hash2(i, 9) * 730;
    if (((x - 640) / 560) ** 2 + ((y - 580) / 310) ** 2 < 1.05) continue;
    waves += `<path d="M ${round1(x - 10)} ${round1(y)} q 5 -4 10 0 q 5 4 10 0" stroke="#4d8798" stroke-width="1.6" fill="none" opacity=".28"/>`;
  }

  const glowDefs = [
    ['glowRed', '#ff6a5e'], ['glowCyan', '#7fe8ff'], ['glowAmber', '#ffb455'], ['glowGreen', '#38d996'],
    ['glowViolet', '#b07cff'], ['glowGold', '#ffe08a'], ['glowWarm', '#ff9a3c'],
  ].map(([id, c]) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".75"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`);
  const beamDefs = [
    ['beamCyan', '#7fe8ff'], ['beamViolet', '#b07cff'],
  ].map(([id, c]) => `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${c}" stop-opacity=".6"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>`);

  const count = projects.length;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="owTitle owDesc">` +
    `<title id="owTitle">Sujal's Overworld — project map</title>` +
    `<desc id="owDesc">An isometric block-style world map. ${esc(String(count))} project structures stand on a green island with a river, forests, paths and a central spawn point: ${esc(projects.map((p) => p.name + ' (' + p.concept + ')').join(', '))}.</desc>` +
    `<defs>` +
    `<linearGradient id="ocean" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11323f"/><stop offset="1" stop-color="#0a1b24"/></linearGradient>` +
    glowDefs.join('') + beamDefs.join('') +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="url(#ocean)"/>` +
    waves +
    `<ellipse cx="640" cy="585" rx="520" ry="290" fill="rgba(0,0,0,0.35)"/>` +
    `<g>${terrain}</g>` +
    `<g>${actors}</g>` +
    `<g>${labels}</g>` +
    // frame
    `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="18" fill="none" stroke="#2a1b10" stroke-width="8"/>` +
    `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" rx="14" fill="none" stroke="#d8a94a" stroke-width="2" stroke-opacity=".55"/>` +
    // title cartouche
    `<g transform="translate(42,34)">` +
    `<rect width="418" height="82" rx="12" fill="rgba(14,10,8,0.72)" stroke="#d8a94a" stroke-opacity=".4" stroke-width="1.5"/>` +
    `<g transform="translate(16,20)">${diamond(15, 22, 14, 7, '#6b4527')}${diamond(15, 16, 14, 7, '#6cb453', 'stroke="#4f8b3c" stroke-width="1.5"')}</g>` +
    `<text x="58" y="40" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="27" font-weight="700" letter-spacing="2.2" fill="#f6ead2">SUJAL&#39;S OVERWORLD</text>` +
    `<text x="59" y="64" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="12" font-weight="700" letter-spacing="2.4" fill="#d8a94a">A WORLD BUILT ONE PROJECT AT A TIME</text>` +
    `</g>` +
    // compass
    `<g transform="translate(1206,78)">` +
    `<circle r="34" fill="rgba(14,10,8,0.72)" stroke="#d8a94a" stroke-opacity=".55" stroke-width="1.5"/>` +
    `<polygon points="0,-27 6,-6 0,0 -6,-6" fill="#e0524a"/><polygon points="0,27 6,6 0,0 -6,6" fill="#cbbfae"/>` +
    `<polygon points="-27,0 -6,6 0,0 -6,-6" fill="#cbbfae"/><polygon points="27,0 6,6 0,0 6,-6" fill="#cbbfae"/>` +
    `<circle r="3.5" fill="#d8a94a"/>` +
    `<text x="0" y="-40" text-anchor="middle" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="14" font-weight="700" fill="#f6ead2">N</text>` +
    `</g>` +
    // footer plate
    `<g transform="translate(640,902)">` +
    `<rect x="-310" y="-22" width="620" height="44" rx="10" fill="rgba(14,10,8,0.78)" stroke="#d8a94a" stroke-opacity=".45" stroke-width="1.5"/>` +
    `<text x="0" y="-2" text-anchor="middle" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="13" font-weight="700" letter-spacing="1.6" fill="#f6ead2">${count} STRUCTURES · 1 SPAWN POINT · EACH BUILDING IS A PROJECT</text>` +
    `<text x="0" y="15" text-anchor="middle" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="11" letter-spacing="1.2" fill="#cbbfae">Map refreshes from projects.config.json — project links are in the README registry</text>` +
    `</g>` +
    `</svg>\n`;
  return svg;
}

// ---------------------------------------------------------------- feature banners
function featureBanner(p) {
  const W = 1280, H = 300;
  const accent = p.accent || '#d8a94a';
  const fn = BUILDINGS[p.structure] || BUILDINGS.outpost;
  const num = String(p.featuredOrder || 1).padStart(2, '0');
  const numTotal = String(Math.max(1, p._featuredTotal || 3)).padStart(2, '0');
  let bg = `<defs>` +
    `<linearGradient id="fbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17110d"/><stop offset="0.62" stop-color="${mix(accent, 0.74)}"/><stop offset="1" stop-color="${mix(accent, 0.55)}"/></linearGradient>` +
    `<radialGradient id="fglow"><stop offset="0" stop-color="${accent}" stop-opacity=".38"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>` +
    `<pattern id="fgrid" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="36" height="36" fill="none"/><path d="M 0 0 L 36 0" stroke="${accent}" stroke-opacity=".1" stroke-width="1"/></pattern>` +
    `</defs>`;
  bg += `<rect width="${W}" height="${H}" fill="url(#fbg)"/>`;
  bg += `<rect width="${W}" height="${H}" fill="url(#fgrid)"/>`;
  bg += `<circle cx="1020" cy="210" r="240" fill="url(#fglow)"/>`;
  bg += `<rect x="0" y="0" width="8" height="${H}" fill="${accent}"/>`;
  bg += `<rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" fill="none" stroke="${accent}" stroke-opacity=".35" stroke-width="1.5"/>`;
  // building
  bg += `<ellipse cx="1024" cy="282" rx="132" ry="24" fill="rgba(0,0,0,0.35)"/>`;
  bg += `<g transform="translate(1024,288) scale(1.36)">${fn(p)}</g>`;
  // text
  const title = p.name.toUpperCase();
  let txt = `<text x="56" y="56" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="14" font-weight="700" letter-spacing="3.2" fill="${accent}">FEATURED BUILD ${num} / ${numTotal} · ${esc(p.structureLabel.toUpperCase())}</text>`;
  txt += `<text x="56" y="132" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="68" font-weight="900" letter-spacing="1.5" fill="${mix(accent, 0.7)}">${esc(title)}</text>`;
  txt += `<text x="53" y="129" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="68" font-weight="900" letter-spacing="1.5" fill="#f7efe0">${esc(title)}</text>`;
  txt += `<rect x="56" y="150" width="76" height="6" rx="3" fill="${accent}"/>`;
  txt += `<text x="56" y="190" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="23" font-weight="700" fill="#e8dcc8">${esc(p.concept)}</text>`;
  txt += `<text x="56" y="226" font-family="'Consolas','Courier New',monospace" font-size="15" fill="${accent}">${esc(p.stack.join('  ·  '))}</text>`;
  txt += `<text x="56" y="264" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="12" letter-spacing="2" fill="#b9ad9c">OPEN SOURCE BUILD · GITHUB.COM/${esc(p.repo.toUpperCase())}</text>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(p.name)} feature banner">` +
    bg + txt + `</svg>\n`
  );
}

// ---------------------------------------------------------------- inventory svg
const INV_COLORS = {
  languages: '#3fa796', backend: '#8d99a6', ai: '#b07cff',
  data: '#f2c14e', frontend: '#6cb453', tools: '#ff9a3c',
};
function buildInventorySvg(inv) {
  const W = 1280, header = 96, footer = 34, COLS = 7, LINE_H = 142;
  const rows = inv.categories.length;
  const lineCount = (cat) => Math.ceil(cat.items.length / COLS);
  const catHeight = (cat) => 16 + lineCount(cat) * LINE_H + 6;
  const H = header + inv.categories.reduce((sum, cat) => sum + catHeight(cat), 0) + footer;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Sujal's developer inventory">`;
  s += `<defs><linearGradient id="ipanel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1510"/><stop offset="1" stop-color="#120d0a"/></linearGradient></defs>`;
  s += `<rect width="${W}" height="${H}" fill="url(#ipanel)"/>`;
  s += `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="14" fill="none" stroke="#3a2a1c" stroke-width="3"/>`;
  s += `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="10" fill="none" stroke="#d8a94a" stroke-opacity=".28" stroke-width="1.5"/>`;
  // header
  s += `<text x="42" y="58" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="30" font-weight="900" letter-spacing="3" fill="#f2c14e">INVENTORY</text>`;
  s += `<text x="250" y="57" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="15" fill="#cbbfae">SUJAL&#39;S TOOLKIT · ${rows} CATEGORIES</text>`;
  s += `<line x1="42" y1="76" x2="${W - 42}" y2="76" stroke="#3a2a1c" stroke-width="2"/>`;
  let y0 = header;
  for (let r = 0; r < rows; r++) {
    const cat = inv.categories[r];
    const col = INV_COLORS[cat.id] || '#d8a94a';
    if (r > 0) s += `<line x1="42" y1="${y0}" x2="${W - 42}" y2="${y0}" stroke="#2a2018" stroke-width="1.5"/>`;
    // category label block
    const map = PIXELS[cat.icon] || PIXELS.house;
    s += `<rect x="42" y="${y0 + 30}" width="64" height="64" rx="8" fill="#241c16" stroke="#3a2a1c" stroke-width="2"/>`;
    s += `<g transform="translate(${42 + 8},${y0 + 30 + 8}) scale(4)">${pixelRects(map)}</g>`;
    s += `<text x="42" y="${y0 + 124}" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="17" font-weight="700" fill="#f7efe0">${esc(cat.label)}</text>`;
    s += `<text x="42" y="${y0 + 144}" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="11.5" fill="#9a8f80">${cat.items.length} items</text>`;
    // slots (wrapped into lines of COLS)
    const slotW = 128, gap = 10, x0 = 236;
    for (let i = 0; i < cat.items.length; i++) {
      const item = cat.items[i];
      const sx = x0 + (i % COLS) * (slotW + gap);
      const sy = y0 + 18 + Math.floor(i / COLS) * LINE_H;
      s += `<g><title>${esc(item.name)} — ${esc(item.note)}</title>`;
      s += `<rect x="${sx}" y="${sy}" width="${slotW}" height="132" rx="8" fill="#1a1410" stroke="#0c0806" stroke-width="2"/>`;
      s += `<rect x="${sx + 7}" y="${sy + 7}" width="${slotW - 14}" height="80" rx="5" fill="${mix(col, 0.72)}" stroke="${col}" stroke-opacity=".35" stroke-width="1.5"/>`;
      s += `<line x1="${sx + 8}" y1="${sy + 8}" x2="${sx + slotW - 8}" y2="${sy + 8}" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>`;
      s += `<g transform="translate(${sx + slotW / 2 - 28},${sy + 15}) scale(${56 / 12})">${pixelRects(map)}</g>`;
      const fs = Math.max(10.5, Math.min(15, 112 / (item.name.length * 0.56)));
      s += `<text x="${sx + slotW / 2}" y="${sy + 112}" text-anchor="middle" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="${round1(fs)}" font-weight="700" fill="#efe4d2">${esc(item.name)}</text>`;
      s += `</g>`;
    }
    y0 += catHeight(cat);
  }
  s += `<text x="${W / 2}" y="${H - 16}" text-anchor="middle" font-family="'Trebuchet MS',Verdana,sans-serif" font-size="12" letter-spacing="1.4" fill="#9a8f80">LISTED TECHNOLOGIES ARE SUPPORTED BY REPOSITORY METADATA OR PROJECT MANIFESTS — NO PROFICIENCY RATINGS</text>`;
  s += `</svg>\n`;
  return s;
}

// ---------------------------------------------------------------- github data
async function fetchRemote(cfg, { offline }) {
  const cache = readJson(CACHE_PATH, null);
  if (offline) {
    return cache ? { ...cache, source: 'cache' } : { date: today(), repos: [], mergedPRs: [], openPRs: [], source: 'empty' };
  }
  const token = process.env.GITHUB_TOKEN || '';
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sujals-overworld-generator',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const api = async (url) => {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`GitHub API ${res.status} for ${url}`);
    return res.json();
  };
  try {
    const repos = [];
    for (let page = 1; page <= 5; page++) {
      const batch = await api(`https://api.github.com/users/${cfg.owner}/repos?per_page=100&page=${page}&sort=updated`);
      for (const r of batch) {
        repos.push({
          name: r.name,
          fullName: r.full_name,
          url: r.html_url,
          description: r.description || '',
          fork: !!r.fork,
          archived: !!r.archived,
          topics: r.topics || [],
          language: r.language || '',
          pushedAt: (r.pushed_at || '').slice(0, 10),
          stars: r.stargazers_count || 0,
        });
      }
      if (batch.length < 100) break;
    }
    repos.sort((a, b) => a.fullName.localeCompare(b.fullName));
    const normalizePR = (i) => {
      const m = /repos\/([^/]+)\/([^/]+)$/.exec(i.repository_url || '');
      const owner = m ? m[1] : '';
      const repo = m ? m[2] : '';
      return { title: i.title, url: i.html_url, owner, repo, fullName: `${owner}/${repo}`, date: (i.closed_at || i.created_at || '').slice(0, 10) };
    };
    const q = encodeURIComponent(`is:pr is:merged author:${cfg.owner}`);
    const mergedRes = await api(`https://api.github.com/search/issues?q=${q}&per_page=100&sort=created&order=asc`);
    const mergedPRs = (mergedRes.items || []).map(normalizePR).sort((a, b) => a.url.localeCompare(b.url));
    const oq = encodeURIComponent(`is:pr is:open author:${cfg.owner}`);
    const openRes = await api(`https://api.github.com/search/issues?q=${oq}&per_page=100`);
    const openPRs = (openRes.items || []).map(normalizePR).sort((a, b) => a.url.localeCompare(b.url));
    const remote = { date: today(), repos, mergedPRs, openPRs };
    // keep cache stable when data is unchanged (avoids pointless daily churn)
    if (cache && JSON.stringify({ ...cache, date: remote.date }) === JSON.stringify(remote)) {
      remote.date = cache.date;
    }
    writeOut('data/github-cache.json', JSON.stringify(remote, null, 2) + '\n');
    return { ...remote, source: 'api' };
  } catch (err) {
    console.warn(`[warn] GitHub API failed (${err.message}). Using cache if present.`);
    return cache ? { ...cache, source: 'cache' } : { date: today(), repos: [], mergedPRs: [], openPRs: [], source: 'empty' };
  }
}

// ---------------------------------------------------------------- project model
function buildProjectList(cfg, repos) {
  const ownerLower = cfg.owner.toLowerCase();
  const curated = cfg.projects.map((p) => ({ ...p, curated: true }));
  const known = new Set(curated.map((p) => p.repo.toLowerCase()));
  const topic = (cfg.showcaseTopic || 'profile-showcase').toLowerCase();
  const excluded = new Set((cfg.excludeRepos || []).map((r) => r.toLowerCase()));
  const discoveredRepos = (repos || [])
    .filter((r) => !r.fork && !r.archived && r.topics.map((t) => t.toLowerCase()).includes(topic))
    .filter((r) => !known.has(r.fullName.toLowerCase()) && !excluded.has(r.fullName.toLowerCase()))
    .filter((r) => cfg.includeProfileRepo || r.name.toLowerCase() !== ownerLower)
    .sort((a, b) => a.name.localeCompare(b.name));

  const used = new Set(curated.filter((p) => p.tile).map((p) => p.tile.join(',')));
  const free = (cfg.freeSlots || []).map((s) => [...s]).filter((s) => !used.has(s.join(',')));
  const palette = ['#3fbf7f', '#e0524a', '#6fd8ff', '#e3b94f', '#ff9a3c', '#b07cff', '#f0a35e', '#38d996'];
  const autoTile = (seed) => {
    if (free.length) return free.shift();
    // deterministic fallback: walk tiles around the island center
    const reserved = new Set(used);
    const cands = [];
    for (let gx = 1; gx < 18; gx++) for (let gy = 1; gy < 18; gy++) {
      const d = (gx - 9) ** 2 + (gy - 9) ** 2;
      if (d <= 42) cands.push([d, gx, gy]);
    }
    cands.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, gx, gy] of cands) {
      if (reserved.has(`${gx},${gy}`)) continue;
      const clash = [...resetClash()];
      function* resetClash() {
        for (const t of [...reserved].map((s) => s.split(',').map(Number))) {
          if (Math.max(Math.abs(t[0] - gx), Math.abs(t[1] - gy)) <= 2) yield t;
        }
      }
      if (clash.length) continue;
      reserved.add(`${gx},${gy}`);
      return [gx, gy];
    }
    return null;
  };

  const discovered = discoveredRepos.map((r) => {
    const slug = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const tile = autoTile(slug);
    if (tile) used.add(tile.join(','));
    const extraTopics = r.topics.filter((t) => t.toLowerCase() !== topic);
    return {
      slug,
      name: r.name,
      repo: r.fullName,
      url: r.url,
      structure: 'outpost',
      structureLabel: 'Outpost',
      category: 'Open source build',
      concept: extraTopics[0] ? extraTopics[0].replace(/[-_]/g, ' ') : 'Open source project',
      stack: r.language ? [r.language] : [],
      shortDescription: r.description || 'Discovered from the profile-showcase topic. Add a curated entry in projects.config.json for a full description.',
      description: r.description || '',
      accent: palette[Math.floor(hash2(slug.length, slug.charCodeAt(0) || 1) * palette.length) % palette.length],
      featured: false,
      tile,
      curated: false,
      discovered: true,
    };
  });

  const all = [...curated, ...discovered];
  const order = new Map(cfg.projects.map((p, i) => [p.slug, i]));
  all.sort((a, b) => {
    const fa = a.featured ? (a.featuredOrder || 99) : 999;
    const fb = b.featured ? (b.featuredOrder || 99) : 999;
    if (fa !== fb) return fa - fb;
    const oa = order.has(a.slug) ? order.get(a.slug) : 1000 + (a.discovered ? 1 : 0);
    const ob = order.has(b.slug) ? order.get(b.slug) : 1000 + (b.discovered ? 1 : 0);
    return oa - ob || a.name.localeCompare(b.name);
  });
  return all;
}

// ---------------------------------------------------------------- README rendering
const iconFor = (p) => (ICON_BY_SLUG[p.slug] ? p.slug : 'outpost');
const stackChips = (stack) => (stack && stack.length ? stack.map((s) => '`' + s + '`').join(' ') : '—');

function renderProjects(cfg, projects, remote) {
  const lines = [];
  lines.push('| Build | Engineering focus | Stack | Repository |');
  lines.push('| :--- | :--- | :--- | :--- |');
  for (const p of projects) {
    const sub = `${p.structureLabel} · ${p.concept}`;
    const desc = p.shortDescription || p.description || '';
    lines.push(
      `| <img src="assets/icons/${iconFor(p)}.svg" width="26" height="26" alt=""> **${p.name}**<br><sub>${sub}</sub> | ${desc} | ${stackChips(p.stack)} | [Repository →](${p.url}) |`
    );
  }
  lines.push('');
  lines.push(
    `<sub>${projects.length} builds mapped · refreshed ${remote.date || today()} · new repos with the <code>${esc(cfg.showcaseTopic || 'profile-showcase')}</code> topic appear here and on the map automatically.</sub>`
  );
  return lines.join('\n');
}

function renderInventory(inv) {
  const lines = [];
  lines.push('| Category | Items |');
  lines.push('| :--- | :--- |');
  for (const cat of inv.categories) {
    const items = cat.items.map((it) => `<abbr title="${esc(it.note)}">${esc(it.name)}</abbr>`).join(' · ');
    lines.push(`| **${cat.label}** | ${items} |`);
  }
  return lines.join('\n');
}

function renderAdvancements(cfg, projects, remote) {
  const merged = remote.mergedPRs || [];
  const open = remote.openPRs || [];
  const ownerLower = (cfg.owner || OWNER).toLowerCase();
  const upstreamMap = new Map();
  for (const pr of merged) {
    if (!pr.owner || pr.owner.toLowerCase() === ownerLower) continue;
    if (!upstreamMap.has(pr.fullName)) upstreamMap.set(pr.fullName, []);
    upstreamMap.get(pr.fullName).push(pr);
  }
  const upstream = [...upstreamMap.keys()].sort((a, b) => a.localeCompare(b));
  const originals = projects.filter((p) => !p.discovered || true).length;
  const aiProjects = projects.filter((p) => /ai|agent|llm|rag|document|research|memory|inference/i.test(`${p.category} ${p.concept} ${p.description || ''}`));
  const sk = merged.filter((pr) => pr.fullName.toLowerCase() === 'sujalspatel/skimroom');
  const adv = cfg.advancements || {};

  const searchUrl = (full) =>
    `https://github.com/${full}/pulls?q=${encodeURIComponent(`is:pr author:${cfg.owner} is:merged`)}`;
  const upLinks = upstream.map((u) => `[${u}](${searchUrl(u)})`).join(', ') || 'none yet';
  const toHtmlLinks = (md) =>
    String(md).replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_, label, url) => `<a href="${url.replace(/&/g, '&amp;')}">${label}</a>`);
  const card = (icon, title, desc, evidence) =>
    `<td align="center" width="33%">\n<img src="assets/advancements/${icon}.svg" width="54" height="54" alt=""><br>\n<b>${title}</b><br>\n<sub>${esc(desc)}<br>${toHtmlLinks(evidence)}</sub>\n</td>`;

  const cards = [];
  cards.push(
    card(
      'getting-wood',
      'Getting Wood',
      'Spawned the first project.',
      `[${esc(adv.firstProject?.name || 'portfolio')}](${adv.firstProject?.url || `https://github.com/${cfg.owner}/${adv.firstProject?.name || 'portfolio'}`}) — first web deployment`
    )
  );
  cards.push(
    card(
      'stone-age',
      'Stone Age',
      `Merged ${merged.length} pull request${merged.length === 1 ? '' : 's'} so far.`,
      `First upstream merge: [${esc(adv.firstMerged?.label || 'first merged PR')}](${adv.firstMerged?.url || '#'})`
    )
  );
  cards.push(
    card(
      'into-the-nether',
      'Into the Nether',
      `Crossed into ${upstream.length} upstream codebase${upstream.length === 1 ? '' : 's'}.`,
      `Merged PRs in: ${upLinks}`
    )
  );
  cards.push(
    card(
      'enchanter',
      'Enchanter',
      'Shipped AI-powered products.',
      (adv.firstProjectAI || []).map((x) => `[${esc(x.label)}](${x.url})`).join(' · ') || `${aiProjects.length} AI builds`
    )
  );
  cards.push(
    card(
      'redstone-engineer',
      'Redstone Engineer',
      'Built complex engineering systems.',
      `[${esc(adv.redstone?.label || 'Skimroom')}](${adv.redstone?.url || '#'})` + (sk.length ? ` · ${sk.length} PRs merged in Skimroom` : '')
    )
  );
  cards.push(
    card(
      'beaconator',
      'Beaconator',
      'Open-source milestone.',
      `${merged.length} merged PRs across ${new Set(merged.map((m) => m.fullName)).size} repositories · ${open.length} open PR${open.length === 1 ? '' : 's'} in review`
    )
  );

  const html =
    `**Verified from public GitHub data (${remote.date || today()}):** ${merged.length} merged pull request${merged.length === 1 ? '' : 's'} · ${upstream.length} upstream repositor${upstream.length === 1 ? 'y' : 'ies'} · ${open.length} open pull request${open.length === 1 ? '' : 's'} in review · ${originals} original builds.\n\n` +
    `<table>\n<tr>\n${cards.slice(0, 3).join('\n')}\n</tr>\n<tr>\n${cards.slice(3).join('\n')}\n</tr>\n</table>`;
  return html;
}

function renderQuests(cfg, remote) {
  const repoByFull = new Map((remote.repos || []).map((r) => [r.fullName.toLowerCase(), r]));
  const lines = ['| Quest | Status | Details |', '| :--- | :--- | :--- |'];
  for (const q of cfg.quests || []) {
    let details = q.note || '';
    if (q.repo) {
      const info = repoByFull.get(q.repo.toLowerCase());
      const link = `[${q.repo.split('/')[1]}](${`https://github.com/${q.repo}`})`;
      details = `${link}${info?.pushedAt ? ` · last push ${info.pushedAt}` : ''}${q.note ? ` — ${q.note}` : ''}`;
    }
    if (q.links?.length) {
      details += (details ? ' ' : '') + q.links.map((l) => `[${esc(l.label)}](${l.url})`).join(' · ');
    }
    lines.push(`| **${esc(q.title)}** | \`${esc((q.status || 'In construction').toUpperCase())}\` | ${details} |`);
  }
  return lines.join('\n');
}

function replaceSection(text, startMarker, endMarker, content) {
  const si = text.indexOf(startMarker);
  const ei = text.indexOf(endMarker);
  if (si === -1 || ei === -1 || ei < si) throw new Error(`Missing markers ${startMarker} / ${endMarker} in README.md`);
  return text.slice(0, si + startMarker.length) + '\n' + content.trim() + '\n' + text.slice(ei);
}

// ---------------------------------------------------------------- main
async function main() {
  const cfg = readJson(CONFIG_PATH, null);
  if (!cfg) throw new Error('projects.config.json not found');
  const inv = readJson(INVENTORY_PATH, null);
  if (!inv) throw new Error('data/inventory.json not found');

  const remote = await fetchRemote(cfg, { offline: OFFLINE });
  console.log(`GitHub data: ${remote.source} (repos: ${(remote.repos || []).length}, merged PRs: ${(remote.mergedPRs || []).length}, open PRs: ${(remote.openPRs || []).length})`);

  const projects = buildProjectList(cfg, remote.repos || []);
  const featured = projects.filter((p) => p.featured);
  for (const p of featured) p._featuredTotal = featured.length;

  // assets
  writeOut('assets/overworld.svg', buildOverworld(cfg, projects));
  writeOut('assets/inventory.svg', buildInventorySvg(inv));

  for (const [slug, key] of Object.entries(ICON_BY_SLUG)) {
    writeOut(`assets/icons/${slug}.svg`, iconFile(key));
  }

  for (const p of featured) writeOut(`assets/features/${p.slug}.svg`, featureBanner(p));

  const advancementIcons = {
    'getting-wood': 'log', 'stone-age': 'stone', 'into-the-nether': 'portal',
    enchanter: 'book', 'redstone-engineer': 'torch', beaconator: 'beacon',
  };
  for (const [name, key] of Object.entries(advancementIcons)) {
    writeOut(`assets/advancements/${name}.svg`, iconFile(key, true));
  }

  // README
  let readme = fs.readFileSync(README_PATH, 'utf8');
  readme = replaceSection(readme, '<!-- PROJECTS:START -->', '<!-- PROJECTS:END -->', renderProjects(cfg, projects, remote));
  readme = replaceSection(readme, '<!-- INVENTORY:START -->', '<!-- INVENTORY:END -->', renderInventory(inv));
  readme = replaceSection(readme, '<!-- ADVANCEMENTS:START -->', '<!-- ADVANCEMENTS:END -->', renderAdvancements(cfg, projects, remote));
  readme = replaceSection(readme, '<!-- QUESTS:START -->', '<!-- QUESTS:END -->', renderQuests(cfg, remote));
  fs.writeFileSync(README_PATH, readme, 'utf8');

  console.log(`Mapped ${projects.length} builds (${projects.filter((p) => p.discovered).length} discovered via topic).`);
  console.log('Wrote assets/overworld.svg, assets/inventory.svg, icons, features, advancements and README sections.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { buildProjectList, buildOverworld, renderProjects, renderInventory, renderAdvancements, renderQuests, buildInventorySvg, featureBanner };
