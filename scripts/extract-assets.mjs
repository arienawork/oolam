import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const raw = (f) => path.resolve('raw-assets', f);
const out = (...p) => path.resolve('public/assets', ...p);

for (const dir of ['bg', 'ui', 'tiles', 'sprites', 'sprites/items', 'plants']) {
  fs.mkdirSync(out(dir), { recursive: true });
}

async function extractSprite(srcFile, region, destPath, { rotate = 0, trim = false, resize = null } = {}) {
  let buf = await sharp(raw(srcFile)).extract(region).png().toBuffer();
  if (rotate) {
    buf = await sharp(buf).rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  }
  if (trim) {
    buf = await sharp(buf).trim().png().toBuffer();
  }
  let pipe = sharp(buf);
  if (resize) pipe = pipe.resize(resize.width, resize.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  await pipe.png().toFile(destPath);
}

// Keep only the largest connected component (removes stray corner pixels from neighboring atlas sprites)
async function extractLargestComponent(srcFile, region, destPath, { rotate = 0, resize = null } = {}) {
  let buf = await sharp(raw(srcFile)).extract(region).png().toBuffer();
  if (rotate) {
    buf = await sharp(buf).rotate(rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  }
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const labels = new Int32Array(w * h);
  let bestLabel = 0, bestCount = 0, curLabel = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (labels[idx] || data[idx * 4 + 3] <= 20) continue;
      curLabel++;
      let count = 0;
      const q = [x, y];
      labels[idx] = curLabel;
      for (let qi = 0; qi < q.length; ) {
        const cx = q[qi++], cy = q[qi++];
        count++;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const nidx = ny * w + nx;
          if (!labels[nidx] && data[nidx * 4 + 3] > 20) {
            labels[nidx] = curLabel;
            q.push(nx, ny);
          }
        }
      }
      if (count > bestCount) { bestCount = count; bestLabel = curLabel; }
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (labels[i] !== bestLabel) data[i * 4 + 3] = 0;
  }
  let clean = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim().png().toBuffer();
  let pipe = sharp(clean);
  if (resize) pipe = pipe.resize(resize.width, resize.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  await pipe.png().toFile(destPath);
}

// Flood-fill remove brown wooden background from card-extracted plant photos -> pure white
async function cleanBrownBorderToWhite(inputBuffer, destPath) {
  const { data, info } = await sharp(inputBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  // Detect wooden board color around edges (approx RGB ~ 158, 125, 76 -> brown/ochre)
  const isWood = (idx) => {
    const r = data[idx * 4], g = data[idx * 4 + 1], b = data[idx * 4 + 2];
    const dr = r - 157, dg = g - 126, db = b - 79;
    return (dr * dr + dg * dg + db * db) < 650;
  };
  const visited = new Uint8Array(w * h);
  const q = [];
  for (let x = 0; x < w; x++) { q.push(x, 0, x, h - 1); }
  for (let y = 0; y < h; y++) { q.push(0, y, w - 1, y); }

  for (let qi = 0; qi < q.length; ) {
    const cx = q[qi++], cy = q[qi++];
    const idx = cy * w + cx;
    if (visited[idx]) continue;
    if (!isWood(idx)) continue;
    visited[idx] = 1;
    data[idx * 4] = 255; data[idx * 4 + 1] = 255; data[idx * 4 + 2] = 255; data[idx * 4 + 3] = 255;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && !visited[ny * w + nx]) {
        q.push(nx, ny);
      }
    }
  }
  // Slightly soften 1px anti-aliased wood fringe adjacent to replaced pixels
  const fringe = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      if (visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w]) {
        const r = data[idx * 4], g = data[idx * 4 + 1], b = data[idx * 4 + 2];
        // If brownish/tan fringe (r > g > b and not bright green)
        if (r > b + 20 && r >= g - 5 && r < 235) fringe.push(idx);
      }
    }
  }
  for (const idx of fringe) {
    data[idx * 4] = 255; data[idx * 4 + 1] = 255; data[idx * 4 + 2] = 255;
  }

  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ background: { r: 255, g: 255, b: 255 }, threshold: 18 })
    .png()
    .toBuffer();

  await sharp(trimmed)
    .resize(350, 350, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .extend({ top: 25, bottom: 25, left: 25, right: 25, background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toFile(destPath);
}

// 1. Backgrounds
fs.copyFileSync(raw('media_1798604518280_9fd6fd3f.webp'), out('bg/sky.webp'));
fs.copyFileSync(raw('media_1798604518791_707142a7.webp'), out('bg/forest.webp'));
fs.copyFileSync(raw('media_1798604522037_d5fac7b1.webp'), out('bg/market.webp'));

// 2. UI elements
await sharp(raw('media_1798604522162_7909d2de.webp')).png().toFile(out('ui/wood-board.png'));

await extractSprite('media_1798604522143_aaa154b9.webp', { left: 3, top: 1754, width: 612, height: 231 }, out('ui/logo.png'), { trim: true });
await extractSprite('media_1798604522137_deafc7dc.webp', { left: 993, top: 9, width: 571, height: 1039 }, out('ui/btn-play.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604522137_deafc7dc.webp', { left: 1063, top: 1067, width: 494, height: 789 }, out('ui/btn-exit.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604522137_deafc7dc.webp', { left: 2, top: 2, width: 978, height: 766 }, out('ui/btn-help.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604518765_788750a7.webp', { left: 96, top: 9, width: 112, height: 112 }, out('ui/btn-continue.png'));
await extractSprite('media_1798604518765_788750a7.webp', { left: 96, top: 139, width: 112, height: 112 }, out('ui/btn-check.png'));
await extractLargestComponent('media_1798604522143_aaa154b9.webp', { left: 1528, top: 614, width: 382, height: 386 }, out('ui/btn-home.png'));
await extractSprite('media_1798604518765_788750a7.webp', { left: 64, top: 448, width: 55, height: 63 }, out('ui/heart.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604522143_aaa154b9.webp', { left: 528, top: 1203, width: 450, height: 502 }, out('ui/clock.png'), { trim: true });
await extractSprite('media_1798604522143_aaa154b9.webp', { left: 0, top: 1140, width: 502, height: 481 }, out('ui/star.png'), { trim: true });
await extractSprite('media_1798604522136_851ce3d1.webp', { left: 1703, top: 502, width: 292, height: 422 }, out('ui/checklist.png'), { trim: true });

// 3. Player, props, chests, snails
await extractSprite('media_1798604518765_788750a7.webp', { left: 194, top: 425, width: 40, height: 63 }, out('sprites/player-idle.png'));
await extractSprite('media_1798604522032_c15e2167.webp', { left: 2, top: 258, width: 40, height: 60 }, out('sprites/player-walk1.png'));
await extractSprite('media_1798604522032_c15e2167.webp', { left: 46, top: 258, width: 40, height: 59 }, out('sprites/player-walk2.png'));

await extractSprite('media_1798604518765_788750a7.webp', { left: 2, top: 425, width: 58, height: 61 }, out('sprites/tree.png'));
await extractSprite('media_1798604518765_788750a7.webp', { left: 130, top: 450, width: 43, height: 60 }, out('sprites/rock.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604522032_c15e2167.webp', { left: 210, top: 386, width: 30, height: 55 }, out('sprites/signpost.png'));
await extractSprite('media_1798604522143_aaa154b9.webp', { left: 157, top: 196, width: 313, height: 431 }, out('sprites/flag.png'), { trim: true });

await extractSprite('media_1798604522136_851ce3d1.webp', { left: 1252, top: 1005, width: 205, height: 304 }, out('sprites/chest-closed.png'), { rotate: 270, trim: true });
await extractSprite('media_1798604522163_d770f935.webp', { left: 1502, top: 1752, width: 381, height: 215 }, out('sprites/chest-open.png'), { trim: true });

await extractSprite('media_1798604522164_42aa09c1.webp', { left: 25, top: 49, width: 156, height: 108 }, out('sprites/snail-1.png'));
await extractSprite('media_1798604522164_42aa09c1.webp', { left: 269, top: 49, width: 164, height: 108 }, out('sprites/snail-2.png'));
await extractSprite('media_1798604522164_42aa09c1.webp', { left: 9, top: 305, width: 168, height: 108 }, out('sprites/snail-3.png'));
await extractSprite('media_1798604522164_42aa09c1.webp', { left: 269, top: 305, width: 164, height: 108 }, out('sprites/snail-4.png'));

// Programmatic pixel-art Whitefly sprites (2 frames: wings up, wings down, facing left like snail)
async function buildPixelSprite(grid, palette, scale, destPath) {
  const h = grid.length;
  const w = grid[0].length;
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = grid[y][x];
      const rgba = palette[ch] ?? [0, 0, 0, 0];
      const idx = (y * w + x) * 4;
      buf[idx] = rgba[0]; buf[idx + 1] = rgba[1]; buf[idx + 2] = rgba[2]; buf[idx + 3] = rgba[3];
    }
  }
  await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .resize(w * scale, h * scale, { kernel: 'nearest' })
    .png()
    .toFile(destPath);
}

const wfPalette = {
  '.': [0, 0, 0, 0],
  'k': [36, 40, 52, 255],      // crisp dark outline
  'w': [248, 252, 255, 255],   // bright white wing
  'c': [214, 232, 245, 255],   // light blue-white wing shade
  'y': [245, 224, 130, 255],   // warm pale yellow body (characteristic of whiteflies!)
  'o': [214, 178, 78, 255],    // body shade
  'r': [212, 62, 54, 255],     // tiny dark-red insect eye
};

// Frame 1: Wings up (16x14)
const wfFrame1 = [
  '.....kkkk.......',
  '....kwwwwk..kkk.',
  '...kwwwwcckkwwwk',
  '...kwwwcccwwccwk',
  '..k.kwwcccwccwk.',
  '.k...kcccccccwk.',
  '..kkkkyyykcckk..',
  '.kyryyyyyyook...',
  '.kyyyyyyyyyook..',
  '..kkyyyyyoook...',
  '....k.k..k.k....',
  '................',
];

// Frame 2: Wings down (16x14)
const wfFrame2 = [
  '................',
  '................',
  '..k.............',
  '.k...kkkk.......',
  '..kkkkyyykkkk...',
  '.kyryyyyyywwwk..',
  '.kyyyyyyywwwwck.',
  '..kkyyyywwccwck.',
  '....k.kwwcccwk..',
  '.......kcccck...',
  '........kkkk....',
  '................',
];

await buildPixelSprite(wfFrame1, wfPalette, 4, out('sprites/whitefly-1.png'));
await buildPixelSprite(wfFrame2, wfPalette, 4, out('sprites/whitefly-2.png'));

// 4. Tiles (48x48 pixel art)
const tiles = [
  ['grass-single', 66, 194],
  ['water-1', 130, 194],
  ['water-2', 194, 194],
  ['dirt-left', 90, 258],
  ['dirt-right', 142, 258],
  ['grass-right', 194, 258],
  ['grass-left', 2, 322],
  ['dirt-mid', 66, 322],
  ['grass-mid1', 2, 386],
  ['grass-mid2', 54, 386],
  ['grass-mid3', 106, 386],
  ['grass-mid4', 158, 386],
];
for (const [name, left, top] of tiles) {
  await extractSprite('media_1798604522032_c15e2167.webp', { left, top, width: 48, height: 48 }, out(`tiles/${name}.png`));
}

// 5. Collectibles (Coloured + Outline)
const items = [
  ['water', 'media_1798604522136_851ce3d1.webp', { left: 1005, top: 475, width: 349, height: 501 }, 0, false],
  ['water-outline', 'media_1798604522136_851ce3d1.webp', { left: 572, top: 0, width: 362, height: 502 }, 0, false],
  ['pot', 'media_1798604522143_aaa154b9.webp', { left: 502, top: 764, width: 502, height: 376 }, 0, false],
  ['pot-outline', 'media_1798604522143_aaa154b9.webp', { left: 0, top: 690, width: 502, height: 376 }, 0, false],
  ['fire', 'media_1798604522137_deafc7dc.webp', { left: 1567, top: 1404, width: 409, height: 501 }, 0, false],
  ['fire-outline', 'media_1798604522136_851ce3d1.webp', { left: 46, top: 0, width: 410, height: 502 }, 0, false],
  ['pan', 'media_1798604522163_d770f935.webp', { left: 16, top: 1028, width: 470, height: 438 }, 0, false],
  ['pan-outline', 'media_1798604522163_d770f935.webp', { left: 518, top: 1028, width: 470, height: 438 }, 0, false],
  ['oil', 'media_1798604522143_aaa154b9.webp', { left: 1622, top: 1511, width: 340, height: 487 }, 0, false],
  ['oil-outline', 'media_1798604522136_851ce3d1.webp', { left: 572, top: 0, width: 362, height: 502 }, 0, false],
  ['ladle', 'media_1798604522163_d770f935.webp', { left: 502, top: 502, width: 502, height: 502 }, 0, false],
  ['ladle-outline', 'media_1798604522163_d770f935.webp', { left: 1003, top: 502, width: 503, height: 502 }, 0, false],
  ['blender', 'media_1798604522136_851ce3d1.webp', { left: 2, top: 503, width: 342, height: 501 }, 0, false],
  ['blender-outline', 'media_1798604522136_851ce3d1.webp', { left: 347, top: 503, width: 343, height: 501 }, 0, false],
  ['star_anise', 'media_1798604522163_d770f935.webp', { left: 1003, top: 0, width: 213, height: 243 }, 0, true],
  ['star_anise-outline', 'media_1798604522163_d770f935.webp', { left: 0, top: 502, width: 212, height: 242 }, 0, true],
  ['pestle_and_mortar', 'media_1798604522163_d770f935.webp', { left: 1507, top: 2, width: 490, height: 500 }, 270, false],
  ['pestle_and_mortar-outline', 'media_1798604522163_d770f935.webp', { left: 502, top: 6, width: 502, height: 490 }, 0, false],
];
for (const [name, src, region, rotate, largestOnly] of items) {
  if (largestOnly) {
    await extractLargestComponent(src, region, out(`sprites/items/${name}.png`), { rotate, resize: { width: 128, height: 128 } });
  } else {
    await extractSprite(src, region, out(`sprites/items/${name}.png`), { rotate, trim: true, resize: { width: 128, height: 128 } });
  }
}

// 6. Plant photos (normalized to crisp 400x400 white-backdrop botanical cards)
async function savePlantCard(inputBuffer, destPath) {
  await sharp(inputBuffer)
    .resize(350, 350, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .extend({ top: 25, bottom: 25, left: 25, right: 25, background: { r: 255, g: 255, b: 255, alpha: 1 } })
    .png()
    .toFile(destPath);
}

const ssgCard = await sharp(
  await sharp(raw('media_1798604522137_deafc7dc.webp')).extract({ left: 1574, top: 2, width: 398, height: 698 }).png().toBuffer()
).rotate(270).png().toBuffer();
const ssgPhoto = await sharp(ssgCard).extract({ left: 455, top: 82, width: 205, height: 220 }).png().toBuffer();
await cleanBrownBorderToWhite(ssgPhoto, out('plants/sabah_snake_grass.png'));

const wbCard = await sharp(
  await sharp(raw('media_1798604522143_aaa154b9.webp')).extract({ left: 628, top: 2, width: 399, height: 698 }).png().toBuffer()
).rotate(270).png().toBuffer();
const wbPhoto = await sharp(wbCard).extract({ left: 440, top: 75, width: 215, height: 245 }).png().toBuffer();
await cleanBrownBorderToWhite(wbPhoto, out('plants/winged_bean.png'));

const bsPhoto = await sharp(raw('media_1798604522137_deafc7dc.webp'))
  .extract({ left: 432, top: 1600, width: 230, height: 210 }).png().toBuffer();
await cleanBrownBorderToWhite(bsPhoto, out('plants/brazilian_spinach.png'));

const vcPhoto = await sharp(raw('media_1798604522136_851ce3d1.webp'))
  .extract({ left: 1502, top: 2, width: 396, height: 496 })
  .flatten({ background: { r: 255, g: 255, b: 255 } })
  .png().toBuffer();
await savePlantCard(vcPhoto, out('plants/vietnamese_coriander.png'));

const ksSrc = 'C:\\Users\\User\\.gemini\\antigravity\\brain\\192819c2-3b3f-4aa4-a3be-d792f978f852\\ulam_raja_kings_salad_1798605024990.jpg';
await savePlantCard(fs.readFileSync(ksSrc), out('plants/kings_salad.png'));

// 7. Re-generate contact sheet
const scratchDir = 'C:\\Users\\User\\.gemini\\antigravity\\brain\\192819c2-3b3f-4aa4-a3be-d792f978f852\\scratch';
const checkFiles = [
  'ui/btn-home.png', 'sprites/items/star_anise.png', 'sprites/items/star_anise-outline.png', 'sprites/items/pestle_and_mortar.png',
  'sprites/whitefly-1.png', 'sprites/whitefly-2.png',
  'plants/sabah_snake_grass.png', 'plants/winged_bean.png', 'plants/brazilian_spinach.png', 'plants/vietnamese_coriander.png', 'plants/kings_salad.png',
];

const cols = 6;
const cell = 120;
const rows = Math.ceil(checkFiles.length / cols);
const composites = [];
for (let i = 0; i < checkFiles.length; i++) {
  const buf = await sharp(out(checkFiles[i]))
    .resize(104, 104, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  composites.push({ input: buf, left: (i % cols) * cell + 8, top: Math.floor(i / cols) * cell + 8 });
}

await sharp({
  create: { width: cols * cell, height: rows * cell, channels: 4, background: { r: 45, g: 52, b: 64, alpha: 1 } }
})
  .composite(composites)
  .png()
  .toFile(path.join(scratchDir, 'contact-sheet-fixed.png'));

console.log('Re-extracted and cleaned all sprites successfully!');
