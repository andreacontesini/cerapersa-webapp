#!/usr/bin/env node
/**
 * Reimposta la password di un operatore (o crea un utente) direttamente su D1, dal Mac.
 * Serve quando una password viene dimenticata: nell'app non c'è il recupero via email.
 *
 *   npm run user:password -- <nome utente>                      reimposta la password
 *   npm run user:password -- <nome utente> --create "<Nome>"    crea l'utente
 *   aggiungi --local per il database di sviluppo invece di quello online
 *
 * Richiede wrangler collegato all'account Cloudflare (npx wrangler login).
 * La nuova password non è provvisoria; le sessioni aperte di quell'utente decadono.
 */
import { execFileSync } from "node:child_process";
import { hashPassword } from "./password-hash.mjs";

const args = process.argv.slice(2);
const local = args.includes("--local");
const createIdx = args.indexOf("--create");
const displayName = createIdx >= 0 ? args[createIdx + 1] : null;
const username = (args.find((a, i) => !a.startsWith("--") && i !== createIdx + 1) ?? "")
  .trim()
  .toLowerCase();

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

if (!username) {
  fail('Uso: npm run user:password -- <nome utente> [--create "Nome"] [--local]');
}
if (!/^[a-z0-9.-]{3,30}$/.test(username)) {
  fail("Nome utente non valido: da 3 a 30 caratteri, lettere, numeri, punto o trattino.");
}
if (createIdx >= 0 && (!displayName || !displayName.trim() || displayName.length > 40)) {
  fail('Con --create indica il nome da mostrare, es. --create "Gilda".');
}

const ENTER = new Set(["\r", "\n", "\u0004"]);
const CTRL_C = "\u0003";
const BACKSPACE = new Set(["\u007f", "\b"]);

/** Legge una riga dal terminale senza mostrarla. */
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    let value = "";
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ENTER.has(ch)) {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === CTRL_C) {
          stdout.write("\n");
          process.exit(130);
        }
        if (BACKSPACE.has(ch)) value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

const sqlText = (v) => `'${String(v).replace(/'/g, "''")}'`;

function d1(sql) {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "DB", local ? "--local" : "--remote", "--json", "--command", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  return JSON.parse(out);
}

const password = await askHidden(`Nuova password per "${username}": `);
if (password.length < 8) fail("La password deve avere almeno 8 caratteri.");
const confirm = await askHidden("Ripeti la password: ");
if (password !== confirm) fail("Le due password non coincidono.");

const hash = await hashPassword(password);
const now = new Date().toISOString();
const where = local ? "database locale" : "database online";

if (createIdx >= 0) {
  const res = d1(
    "INSERT INTO users (username, display_name, password_hash, created_at) " +
      `SELECT ${sqlText(username)}, ${sqlText(displayName.trim())}, ${sqlText(hash)}, ${sqlText(now)} ` +
      `WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = ${sqlText(username)})`,
  );
  if ((res[0]?.meta?.changes ?? 0) === 0) fail(`L'utente "${username}" esiste già (${where}).`);
  console.log(`\n✔ Utente "${username}" (${displayName.trim()}) creato nel ${where}.\n`);
} else {
  const res = d1(
    `UPDATE users SET password_hash = ${sqlText(hash)}, must_change_password = 0, ` +
      `session_version = session_version + 1 WHERE username = ${sqlText(username)}`,
  );
  if ((res[0]?.meta?.changes ?? 0) === 0) {
    fail(`Nessun utente "${username}" nel ${where}. Per crearlo aggiungi --create "Nome".`);
  }
  console.log(`\n✔ Password di "${username}" reimpostata nel ${where}. Ora può entrare.\n`);
}
