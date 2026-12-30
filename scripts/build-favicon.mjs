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
    <radialGradient id="glow" cx="50%" cy="50%" r="48%">
      <stop offset="0%" stop-color="#FFF4B8" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#FFF4B8" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="6" y="6" width="${size - 12}" height="${size - 12}" rx="52" fill="url(#bgGrad)" stroke="#8BD643" stroke-width="12"/>
  <rect x="14" y="14" width="${size - 28}" height="${size - 28}" rx="44" fill="url(#glow)"/>
</svg>
`);

// Scale OoLam yellow logo cleanly centered inside the badge
const logoW = 224;
const logoH = 110;
const logoBuf = await sharp(path.resolve('public/assets/ui/logo.png'))
  .resize(logoW, logoH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

const favicon256 = await sharp(svgBg)
  .composite([
    {
      input: logoBuf,
      left: Math.round((size - logoW) / 2),
      top: Math.round((size - logoH) / 2),
    },
  ])
  .png()
  .toBuffer();

await sharp(favicon256).toFile(path.resolve('public/favicon.png'));
await sharp(favicon256).resize(180, 180).png().toFile(path.resolve('public/apple-touch-icon.png'));
await sharp(favicon256).resize(32, 32).png().toFile(path.resolve('public/favicon-32x32.png'));

console.log('Generated OoLam-only favicon.png, favicon-32x32.png, and apple-touch-icon.png!');
