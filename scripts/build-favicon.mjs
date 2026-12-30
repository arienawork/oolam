import sharp from 'sharp';
import path from 'node:path';

const size = 256;
const svgBg = Buffer.from(`
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#537538"/>
      <stop offset="100%" stop-color="#2F4621"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="46%">
      <stop offset="0%" stop-color="#FFF4B8" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#FFF4B8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="6" y="6" width="${size - 12}" height="${size - 12}" rx="52" fill="url(#bgGrad)" stroke="#8BD643" stroke-width="12"/>
  <rect x="14" y="14" width="${size - 28}" height="${size - 28}" rx="44" fill="url(#glow)"/>
</svg>
`);

// Scale pixel player cleanly with nearest-neighbor (40x63 -> 80x126 -> crisp pixels!)
const playerBuf = await sharp(path.resolve('public/assets/sprites/player-walk1.png'))
  .resize(96, 136, { fit: 'contain', kernel: 'nearest', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

// Scale OoLam yellow logo cleanly across the bottom of the badge
const logoBuf = await sharp(path.resolve('public/assets/ui/logo.png'))
  .resize(212, 82, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

const favicon256 = await sharp(svgBg)
  .composite([
    { input: playerBuf, left: Math.round((size - 96) / 2), top: 24 },
    { input: logoBuf, left: Math.round((size - 212) / 2), top: 156 },
  ])
  .png()
  .toBuffer();

await sharp(favicon256).toFile(path.resolve('public/favicon.png'));
await sharp(favicon256).resize(180, 180).png().toFile(path.resolve('public/apple-touch-icon.png'));
await sharp(favicon256).resize(32, 32).png().toFile(path.resolve('public/favicon-32x32.png'));

console.log('Generated favicon.png, favicon-32x32.png, and apple-touch-icon.png!');
