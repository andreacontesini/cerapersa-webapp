import { afterEach, describe, expect, it, vi } from "vitest";
import { retryBrevoSync } from "./brevo-sync";
import { createTestDb } from "./db/sqlite-test";
import type { BrevoEnv } from "./env";
import { insertEvent } from "./events-repo";
import { insertSale } from "./sales-repo";
import {
  listSystemLog,
  LOG_RETENTION_DAYS,
  pruneSystemLog,
  recentErrorCount,
  systemLog,
} from "./system-log";

const silence = () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("registro di sistema", () => {
  it("scrive, filtra per gravità e origine, dal più recente", async () => {
    silence();
    const db = createTestDb();
    await systemLog(db, { level: "info", source: "ordini", message: "Ordine n. 1 ricevuto" });
    await systemLog(db, { level: "warn", source: "brevo", message: "Brevo non risponde" });
    await systemLog(db, {
      level: "error",
      source: "server",
      message: "Errore",
      detail: new Error("boom"),
    });
    expect((await listSystemLog(db)).map((r) => r.message)).toEqual([
      "Errore",
      "Brevo non risponde",
      "Ordine n. 1 ricevuto",
    ]);
    expect((await listSystemLog(db, { minLevel: "warn" })).map((r) => r.level)).toEqual([
      "error",
      "warn",
    ]);
    expect((await listSystemLog(db, { minLevel: "error" })).map((r) => r.level)).toEqual(["error"]);
    expect((await listSystemLog(db, { source: "ordini" })).map((r) => r.source)).toEqual([
      "ordini",
    ]);
    const [err] = await listSystemLog(db, { minLevel: "error" });
    expect(err.detail).toContain("boom");
  });

  it("pagine: voci più vecchie di un id", async () => {
    silence();
    const db = createTestDb();
    for (let i = 1; i <= 5; i++) {
      await systemLog(db, { level: "info", source: "ordini", message: `voce ${i}` });
    }
    const page1 = await listSystemLog(db, { limit: 2 });
    expect(page1.map((r) => r.message)).toEqual(["voce 5", "voce 4"]);
    const page2 = await listSystemLog(db, { limit: 2, beforeId: page1[1].id });
    expect(page2.map((r) => r.message)).toEqual(["voce 3", "voce 2"]);
  });

  it("errori recenti (pallino rosso) e pulizia dopo 60 giorni", async () => {
    silence();
    const db = createTestDb();
    const now = Date.UTC(2026, 11, 20, 12);
    const day = 86_400_000;
    await systemLog(
      db,
      { level: "error", source: "server", message: "vecchio" },
      new Date(now - 70 * day),
    );
    await systemLog(
      db,
      { level: "error", source: "server", message: "ieri" },
      new Date(now - 2 * day),
    );
    await systemLog(
      db,
      { level: "error", source: "server", message: "adesso" },
      new Date(now - 1000),
    );
    await systemLog(
      db,
      { level: "warn", source: "brevo", message: "avviso" },
      new Date(now - 1000),
    );
    expect(await recentErrorCount(db, 24, now)).toBe(1);
    await pruneSystemLog(db, now);
    expect((await listSystemLog(db)).map((r) => r.message)).toEqual(["avviso", "adesso", "ieri"]);
    expect(LOG_RETENTION_DAYS).toBe(60);
  });

  it("non fa mai fallire chi lo chiama", async () => {
    silence();
    const broken = {
      prepare: () => {
        throw new Error("database giù");
      },
    } as never;
    await expect(
      systemLog(broken, { level: "error", source: "server", message: "x" }),
    ).resolves.toBeUndefined();
  });
});

describe("Brevo nel registro", () => {
  it("registra il primo errore di una vendita una volta sola e poi il recupero", async () => {
    silence();
    const db = createTestDb();
    await insertEvent(db, {
      id: "e1",
      name: "Fiera",
      date: "2026-12-20",
      location: null,
      status: "active",
    });
    await insertSale(db, {
      id: "s1",
      eventId: "e1",
      eventName: "Fiera",
      createdAt: "2026-11-20T09:00:00.000Z",
      payment: "contanti",
      subtotalCents: 2400,
      discountCents: 0,
      totalCents: 2400,
      cashReceivedCents: null,
      customerEmail: "cliente@example.com",
      stockPlan: {},
      lines: [],
    });
    const env: BrevoEnv = {
      BREVO_API_KEY: "xkeysib-abcdefghij",
      BREVO_LIST_ID: 6,
      BREVO_ATTR_FIRSTNAME: "FIRSTNAME",
      BREVO_ATTR_LASTNAME: "LASTNAME",
      BREVO_ATTR_EVENT: "EVENTO",
    };
    let ok = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ok ? new Response(null, { status: 204 }) : new Response("{}", { status: 503 }),
      ),
    );
    await retryBrevoSync(db, env);
    await retryBrevoSync(db, env);
    await retryBrevoSync(db, env);
    expect((await listSystemLog(db, { source: "brevo" })).map((r) => r.level)).toEqual(["warn"]);
    ok = true;
    await retryBrevoSync(db, env);
    expect((await listSystemLog(db, { source: "brevo" })).map((r) => r.level)).toEqual([
      "info",
      "warn",
    ]);
  });
});
