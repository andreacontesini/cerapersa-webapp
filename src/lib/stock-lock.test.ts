import { describe, expect, it } from "vitest";
import { createTestDb } from "./db/sqlite-test";
import {
  busyMessage,
  LOCK_TTL_MS,
  release,
  StockBusyError,
  tryAcquire,
  withStockLock,
} from "./stock-lock";

const andrea = { userName: "Andrea", operation: "sale" as const };
const gilda = { userName: "Gilda", operation: "cancel" as const };

describe("blocco delle giacenze", () => {
  it("uno alla volta: il secondo sa chi lo tiene e cosa sta facendo", async () => {
    const db = createTestDb();
    const t = 1_000_000;
    const a = await tryAcquire(db, andrea, t);
    expect(a.ok).toBe(true);
    expect(await tryAcquire(db, gilda, t + 1000)).toEqual({
      ok: false,
      by: "Andrea",
      operation: "sale",
    });
    if (a.ok) await release(db, a.token);
    expect((await tryAcquire(db, gilda, t + 2000)).ok).toBe(true);
  });

  it("scade da solo (dispositivo spento o rete persa a metà)", async () => {
    const db = createTestDb();
    const t = 1_000_000;
    await tryAcquire(db, andrea, t);
    expect((await tryAcquire(db, gilda, t + LOCK_TTL_MS - 1)).ok).toBe(false);
    expect((await tryAcquire(db, gilda, t + LOCK_TTL_MS)).ok).toBe(true);
  });

  it("chi l'ha perso per scadenza non libera quello preso da un altro", async () => {
    const db = createTestDb();
    const t = 1_000_000;
    const a = await tryAcquire(db, andrea, t);
    await tryAcquire(db, gilda, t + LOCK_TTL_MS);
    if (a.ok) await release(db, a.token);
    expect(await tryAcquire(db, andrea, t + LOCK_TTL_MS + 1)).toMatchObject({
      ok: false,
      by: "Gilda",
    });
  });

  it("occupato: errore immediato con l'avviso per l'altro operatore", async () => {
    const db = createTestDb();
    await tryAcquire(db, andrea);
    const err = await withStockLock(db, gilda, async () => "mai").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StockBusyError);
    expect((err as Error).message).toBe("Andrea sta registrando una vendita");
    expect(busyMessage(null, "online")).toBe("La cassa sta registrando un ordine online");
  });

  it("rilasciato anche se l'operazione fallisce", async () => {
    const db = createTestDb();
    await expect(
      withStockLock(db, andrea, async () => {
        throw new Error("WooCommerce non risponde");
      }),
    ).rejects.toThrow("WooCommerce non risponde");
    expect((await tryAcquire(db, gilda)).ok).toBe(true);
  });

  it("chi può aspettare (ordini online) entra appena si libera", async () => {
    const db = createTestDb();
    const order: string[] = [];
    const first = withStockLock(db, andrea, async () => {
      order.push("vendita inizia");
      await new Promise((r) => setTimeout(r, 400));
      order.push("vendita finisce");
    });
    await new Promise((r) => setTimeout(r, 50));
    const second = withStockLock(
      db,
      { userName: null, operation: "online" },
      async () => {
        order.push("ordine online");
      },
      { waitMs: 5_000 },
    );
    await Promise.all([first, second]);
    expect(order).toEqual(["vendita inizia", "vendita finisce", "ordine online"]);
  });
});
