// Genera le icone dell'app dal simbolo (public/brand/simbolo.svg) su sfondo bianco.
// Uso: node scripts/app-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const src = readFileSync("public/brand/simbolo.svg", "utf8");
const [, , vw, vh] = src
  .match(/viewBox="([^"]+)"/)[1]
  .split(/\s+/)
  .map(Number);
const inner = src.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

// Simbolo centrato su un quadrato bianco; scale = lato del simbolo rispetto al quadrato
function svg(size, scale, radius = 0) {
  const s = (size * scale) / Math.max(vw, vh);
  const x = (size - vw * s) / 2;
  const y = (size - vh * s) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#ffffff"/><g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(5)})">${inner.trim()}</g></svg>`;
}

const png = (size, scale, out) =>
  sharp(Buffer.from(svg(size, scale)))
    .png({ compressionLevel: 9 })
    .toFile(out);

await png(192, 0.62, "public/icons/icon-192.png");
await png(512, 0.62, "public/icons/icon-512.png");
// Maskable: Android ritaglia fino al cerchio dell'80%, il simbolo resta nella zona sicura
await png(512, 0.5, "public/icons/icon-maskable-512.png");
// iPhone/iPad e Safari su Mac: quadrato pieno, gli angoli li arrotonda il sistema
await png(180, 0.62, "public/apple-touch-icon.png");
// Favicon della scheda del browser
writeFileSync("src/app/icon.svg", svg(64, 0.72, 14) + "\n");
console.log("Icone generate");
