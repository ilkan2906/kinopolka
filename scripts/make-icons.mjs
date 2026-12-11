// Генератор иконок PWA для «КиноПолки».
// Запуск: node scripts/make-icons.mjs
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const outDir = new URL("../public/icons/", import.meta.url);
await mkdir(outDir, { recursive: true });
const outPath = (file) => fileURLToPath(new URL(file, outDir));

const gold = "#e8b45a";
const dark = "#0b0c10";

const mark = `
  <rect x="88" y="80" width="336" height="352" rx="40" fill="${gold}"/>
  <rect x="150" y="112" width="212" height="288" rx="18" fill="${dark}"/>
  <g fill="${dark}">
    <rect x="112" y="120" width="24" height="30" rx="7"/>
    <rect x="112" y="190" width="24" height="30" rx="7"/>
    <rect x="112" y="260" width="24" height="30" rx="7"/>
    <rect x="112" y="330" width="24" height="30" rx="7"/>
    <rect x="376" y="120" width="24" height="30" rx="7"/>
    <rect x="376" y="190" width="24" height="30" rx="7"/>
    <rect x="376" y="260" width="24" height="30" rx="7"/>
    <rect x="376" y="330" width="24" height="30" rx="7"/>
  </g>
  <path d="M226 200 L306 256 L226 312 Z" fill="${gold}"/>
`;

const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${dark}"/>
  ${mark}
</svg>`;

const square = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${dark}"/>
  <g transform="translate(256 256) scale(0.74) translate(-256 -256)">
    ${mark}
  </g>
</svg>`;

async function render(svg, size, file) {
  await sharp(Buffer.from(svg))
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(outPath(file));
  console.log(`public/icons/${file}`);
}

await render(rounded, 192, "icon-192.png");
await render(rounded, 512, "icon-512.png");
await render(square, 512, "icon-maskable-512.png");
await render(rounded, 180, "apple-touch-icon.png");
