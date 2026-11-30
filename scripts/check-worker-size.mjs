// Controlla che il Worker Cloudflare resti nei limiti del piano gratuito.
// Uso: npm run cf:size  (esegue la build OpenNext e un deploy "a secco", senza pubblicare)
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LIMIT_KIB = 3 * 1024; // limite piano gratuito: 3 MiB compressi
const WARN_KIB = LIMIT_KIB * 0.8; // avviso all'80%

const skipBuild = process.argv.includes("--skip-build");
if (!skipBuild) execSync("npx opennextjs-cloudflare build", { stdio: "inherit" });

const outdir = mkdtempSync(join(tmpdir(), "cf-size-"));
let output;
try {
  output = execSync(`npx wrangler deploy --dry-run --outdir "${outdir}"`, { encoding: "utf8" });
} finally {
  rmSync(outdir, { recursive: true, force: true });
}

const match = output.match(/Total Upload:\s*([\d.]+)\s*KiB\s*\/\s*gzip:\s*([\d.]+)\s*KiB/);
if (!match) {
  console.error("Impossibile leggere la dimensione dal dry-run di wrangler:\n" + output);
  process.exit(1);
}
const gzip = Number(match[2]);
const pct = ((gzip / LIMIT_KIB) * 100).toFixed(0);
const msg = `Worker compresso: ${(gzip / 1024).toFixed(2)} MiB su ${LIMIT_KIB / 1024} MiB (${pct}%)`;

if (gzip > LIMIT_KIB) {
  console.error(`❌ ${msg} — LIMITE SUPERATO`);
  process.exit(1);
} else if (gzip > WARN_KIB) {
  console.warn(`⚠️  ${msg} — vicino al limite`);
} else {
  console.log(`✅ ${msg}`);
}
