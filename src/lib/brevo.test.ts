import { afterEach, describe, expect, it, vi } from "vitest";
import { brevoContactPayload } from "./brevo";
import { retryBrevoSync, syncSaleToBrevo } from "./brevo-sync";
import { createTestDb } from "./db/sqlite-test";
import { parseEnv, schemas, type BrevoEnv } from "./env";
import { insertSale } from "./sales-repo";

const env: BrevoEnv = parseEnv(
  schemas.brevoSchema,
  { BREVO_API_KEY: "xkeysib-test-1234567890", BREVO_LIST_ID: "7" },
  "Brevo",
);

afterEach(() => vi.unstubAllGlobals());

describe("contatto per Brevo", () => {
  it("usa gli attributi standard di Brevo, l'evento e la lista", () => {
    expect(env).toMatchObject({
      BREVO_ATTR_FIRSTNAME: "FIRSTNAME",
      BREVO_ATTR_LASTNAME: "LASTNAME",
      BREVO_ATTR_EVENT: "EVENTO",
      BREVO_LIST_ID: 7,
    });
    expect(
      brevoContactPayload(
        {
          email: "giulia@example.it",
          firstName: "Giulia",
          lastName: "Rossi",
          eventName: "Beauty Garden",
        },
        env,
      ),
    ).toEqual({
      email: "giulia@example.it",
      attributes: { EVENTO: "Beauty Garden", FIRSTNAME: "Giulia", LASTNAME: "Rossi" },
      updateEnabled: true,
      listIds: [7],
    });
  });

  it("non invia nome e cognome vuoti (non cancellano quelli già su Brevo)", () => {
    const p = brevoContactPayload(
      { email: "a@b.it", firstName: null, lastName: null, eventName: "Fiera" },
      { ...env, BREVO_LIST_ID: null },
    );
    expect(p).toEqual({ email: "a@b.it", attributes: { EVENTO: "Fiera" }, updateEnabled: true });
  });
});

async function seedSale(
  db: ReturnType<typeof createTestDb>,
  id: string,
  email: string | null,
  createdAt: string,
) {
  await insertSale(db, {
    id,
    eventId: "e1",
    eventName: "Beauty Garden",
    createdAt,
    payment: "contanti",
    subtotalCents: 2400,
    discountCents: 0,
    totalCents: 2400,
    cashReceivedCents: null,
    customerEmail: email,
    customerFirstName: "Giulia",
    customerLastName: null,
    stockPlan: {},
    lines: [],
  });
}

describe("invio a Brevo dopo la vendita", () => {
  it("crea o aggiorna il contatto e segna la vendita come inviata", async () => {
    const calls: { url: string; body: unknown; key: string | null }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({
          url,
          body: JSON.parse(String(init.body)),
          key: new Headers(init.headers).get("api-key"),
        });
        return new Response(null, { status: 204 }); // contatto già esistente, aggiornato
      }),
    );
    const db = createTestDb();
    await seedSale(db, "s1", "giulia@example.it", new Date().toISOString());
    await syncSaleToBrevo("s1", db, env);
    expect(calls).toEqual([
      {
        url: "https://api.brevo.com/v3/contacts",
        key: "xkeysib-test-1234567890",
        body: {
          email: "giulia@example.it",
          attributes: { EVENTO: "Beauty Garden", FIRSTNAME: "Giulia" },
          updateEnabled: true,
          listIds: [7],
        },
      },
    ]);
    expect(db.raw.prepare("SELECT brevo_status, brevo_error FROM sales").get()).toEqual({
      brevo_status: "synced",
      brevo_error: null,
    });
  });

  it("se Brevo rifiuta, segna l'errore e il nuovo tentativo lo invia", async () => {
    const db = createTestDb();
    await seedSale(db, "s1", "giulia@example.it", "2026-11-30T10:00:00Z");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: "unauthorized", message: "Key not found" }), {
            status: 401,
          }),
      ),
    );
    await syncSaleToBrevo("s1", db, env);
    expect(db.raw.prepare("SELECT brevo_status, brevo_error FROM sales").get()).toEqual({
      brevo_status: "error",
      brevo_error: "Brevo ha rifiutato il contatto (401: Key not found)",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: 1 }), { status: 201 })),
    );
    expect(await retryBrevoSync(db, env)).toBe(1);
    expect(db.raw.prepare("SELECT brevo_status FROM sales").get()).toEqual({
      brevo_status: "synced",
    });
    expect(await retryBrevoSync(db, env)).toBe(0);
  });

  it("senza email o senza chiave Brevo non invia nulla", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const db = createTestDb();
    await seedSale(db, "s1", null, "2026-11-30T10:00:00Z");
    await syncSaleToBrevo("s1", db, env);
    await seedSale(db, "s2", "a@b.it", "2026-11-30T10:00:00Z");
    await syncSaleToBrevo("s2", db, null);
    expect(await retryBrevoSync(db, null)).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
