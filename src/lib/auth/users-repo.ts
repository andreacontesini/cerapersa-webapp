import type { D1Database } from "../db/d1";
import { normalizeUsername } from "./password";

export interface UserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  must_change_password: number;
  session_version: number;
  created_at: string;
  created_by: number | null;
  last_login_at: string | null;
}

/** Dati dell'utente senza l'hash della password (per pagine e intestazione). */
export type PublicUser = Omit<UserRow, "password_hash">;

const now = () => new Date().toISOString();

export function toPublicUser(row: UserRow): PublicUser {
  const { password_hash, ...user } = row;
  void password_hash; // l'hash non esce mai da qui
  return user;
}

export async function hasUsers(db: D1Database): Promise<boolean> {
  return (await db.prepare("SELECT 1 AS x FROM users LIMIT 1").first()) !== null;
}

export const getUserById = (db: D1Database, id: number) =>
  db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();

export const getUserByUsername = (db: D1Database, username: string) =>
  db
    .prepare("SELECT * FROM users WHERE username = ?")
    .bind(normalizeUsername(username))
    .first<UserRow>();

export async function listUsers(db: D1Database): Promise<PublicUser[]> {
  const { results } = await db.prepare("SELECT * FROM users ORDER BY id").all<UserRow>();
  return results.map(toPublicUser);
}

const isUniqueError = (e: unknown) => /UNIQUE/i.test(String((e as Error)?.message ?? e));

export type CreateResult = { ok: true; user: UserRow } | { ok: false; reason: "taken" | "exists" };

/** Primo account: creato solo se non esiste ancora nessun utente (istruzione atomica). */
export async function createFirstUser(
  db: D1Database,
  u: { username: string; displayName: string; passwordHash: string },
): Promise<CreateResult> {
  const row = await db
    .prepare(
      `INSERT INTO users (username, display_name, password_hash, created_at)
       SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)
       RETURNING *`,
    )
    .bind(normalizeUsername(u.username), u.displayName.trim(), u.passwordHash, now())
    .first<UserRow>();
  return row ? { ok: true, user: row } : { ok: false, reason: "exists" };
}

/** Account di un altro operatore, con password provvisoria (da cambiare al primo accesso). */
export async function createUser(
  db: D1Database,
  u: { username: string; displayName: string; passwordHash: string; createdBy: number },
): Promise<CreateResult> {
  try {
    const row = await db
      .prepare(
        `INSERT INTO users (username, display_name, password_hash, must_change_password, created_at, created_by)
         VALUES (?, ?, ?, 1, ?, ?) RETURNING *`,
      )
      .bind(normalizeUsername(u.username), u.displayName.trim(), u.passwordHash, now(), u.createdBy)
      .first<UserRow>();
    return { ok: true, user: row! };
  } catch (e) {
    if (isUniqueError(e)) return { ok: false, reason: "taken" };
    throw e;
  }
}

/** Nome utente e nome visualizzato. false se il nome utente è già di un altro. */
export async function updateProfile(
  db: D1Database,
  id: number,
  p: { username: string; displayName: string },
): Promise<boolean> {
  try {
    await db
      .prepare("UPDATE users SET username = ?, display_name = ? WHERE id = ?")
      .bind(normalizeUsername(p.username), p.displayName.trim(), id)
      .run();
    return true;
  } catch (e) {
    if (isUniqueError(e)) return false;
    throw e;
  }
}

/**
 * Nuova password: toglie l'obbligo di cambiarla e incrementa la versione delle sessioni,
 * così le altre sessioni dell'utente decadono. Restituisce la nuova versione.
 */
export async function setUserPassword(
  db: D1Database,
  id: number,
  passwordHash: string,
): Promise<number> {
  const row = await db
    .prepare(
      `UPDATE users SET password_hash = ?, must_change_password = 0, session_version = session_version + 1
       WHERE id = ? RETURNING session_version`,
    )
    .bind(passwordHash, id)
    .first<{ session_version: number }>();
  return row?.session_version ?? 0;
}

export async function touchLogin(db: D1Database, id: number) {
  await db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now(), id).run();
}
