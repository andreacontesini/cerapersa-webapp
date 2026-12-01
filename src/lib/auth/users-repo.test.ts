import { describe, expect, it } from "vitest";
import { createTestDb } from "../db/sqlite-test";
import {
  createFirstUser,
  createUser,
  getUserByUsername,
  hasUsers,
  listUsers,
  setUserPassword,
  updateProfile,
} from "./users-repo";

const first = { username: "Andrea", displayName: "Andrea", passwordHash: "h1" };

describe("utenti", () => {
  it("il primo account si crea una sola volta", async () => {
    const db = createTestDb();
    expect(await hasUsers(db)).toBe(false);
    const res = await createFirstUser(db, first);
    expect(res).toMatchObject({ ok: true, user: { username: "andrea", must_change_password: 0 } });
    expect(await hasUsers(db)).toBe(true);
    // un secondo "primo account" (es. due schede insieme) non passa
    expect(await createFirstUser(db, { ...first, username: "altro" })).toEqual({
      ok: false,
      reason: "exists",
    });
  });

  it("l'altro operatore nasce con password provvisoria; nomi utente unici senza maiuscole", async () => {
    const db = createTestDb();
    const a = await createFirstUser(db, first);
    if (!a.ok) throw new Error();
    const g = await createUser(db, {
      username: "gilda",
      displayName: "Gilda",
      passwordHash: "h2",
      createdBy: a.user.id,
    });
    expect(g).toMatchObject({ ok: true, user: { must_change_password: 1, created_by: a.user.id } });
    expect(
      await createUser(db, {
        username: "GILDA",
        displayName: "Doppione",
        passwordHash: "h3",
        createdBy: a.user.id,
      }),
    ).toEqual({ ok: false, reason: "taken" });
    expect((await getUserByUsername(db, " Gilda "))?.display_name).toBe("Gilda");
    expect((await listUsers(db)).map((u) => u.username)).toEqual(["andrea", "gilda"]);
    // l'hash della password non esce mai dall'elenco
    expect(Object.keys((await listUsers(db))[0])).not.toContain("password_hash");
  });

  it("cambio password: niente più provvisoria e versione delle sessioni +1", async () => {
    const db = createTestDb();
    const a = await createFirstUser(db, first);
    if (!a.ok) throw new Error();
    const g = await createUser(db, {
      username: "gilda",
      displayName: "Gilda",
      passwordHash: "tmp",
      createdBy: a.user.id,
    });
    if (!g.ok) throw new Error();
    expect(await setUserPassword(db, g.user.id, "nuova")).toBe(g.user.session_version + 1);
    expect(await getUserByUsername(db, "gilda")).toMatchObject({
      password_hash: "nuova",
      must_change_password: 0,
    });
  });

  it("cambio del nome utente: rifiutato se è già di un altro", async () => {
    const db = createTestDb();
    const a = await createFirstUser(db, first);
    if (!a.ok) throw new Error();
    await createUser(db, {
      username: "gilda",
      displayName: "Gilda",
      passwordHash: "h",
      createdBy: a.user.id,
    });
    expect(await updateProfile(db, a.user.id, { username: "gilda", displayName: "A" })).toBe(false);
    expect(
      await updateProfile(db, a.user.id, { username: "andrea.c", displayName: "Andrea C." }),
    ).toBe(true);
    expect((await getUserByUsername(db, "andrea.c"))?.display_name).toBe("Andrea C.");
  });
});
