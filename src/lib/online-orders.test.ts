import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { shortCustomerName, takeFromEvent, verifyWebhookSignature } from "./online-orders";

describe("firma del webhook WooCommerce", () => {
  const secret = "segreto-del-webhook-123";
  const body = JSON.stringify({ id: 2481, status: "processing" });
  const sign = (b: string, s = secret) => createHmac("sha256", s).update(b).digest("base64");

  it("accetta la firma corretta", async () => {
    expect(await verifyWebhookSignature(body, sign(body), secret)).toBe(true);
  });
  it("rifiuta firme sbagliate, assenti o di un altro corpo", async () => {
    expect(await verifyWebhookSignature(body, sign(body, "altro-segreto-xyz"), secret)).toBe(false);
    expect(await verifyWebhookSignature(body + " ", sign(body), secret)).toBe(false);
    expect(await verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(await verifyWebhookSignature(body, "non base64 !!", secret)).toBe(false);
  });
});

describe("pezzi da prendere dal banco", () => {
  it("nessuno se a casa ce n'erano abbastanza", () => {
    // totale 10 (dopo l'ordine), banco 3 → a casa prima: 10 + 2 − 3 = 9
    expect(takeFromEvent({ orderedQty: 2, totalAfter: 10, eventStock: 3 })).toBe(0);
  });
  it("tutti se a casa non c'era niente", () => {
    // totale 2 dopo l'ordine, banco 4 → a casa prima: 2 + 2 − 4 = 0
    expect(takeFromEvent({ orderedQty: 2, totalAfter: 2, eventStock: 4 })).toBe(2);
  });
  it("in parte: 3 ordinati, 1 a casa → 2 dal banco", () => {
    // totale 2 dopo l'ordine, banco 4 → a casa prima: 2 + 3 − 4 = 1
    expect(takeFromEvent({ orderedQty: 3, totalAfter: 2, eventStock: 4 })).toBe(2);
  });
  it("mai più dei pezzi al banco, e niente se il banco è vuoto", () => {
    expect(takeFromEvent({ orderedQty: 5, totalAfter: -3, eventStock: 2 })).toBe(2);
    expect(takeFromEvent({ orderedQty: 2, totalAfter: 0, eventStock: 0 })).toBe(0);
  });
});

describe("nome del cliente", () => {
  it("nome e iniziale del cognome", () => {
    expect(shortCustomerName("Giulia", "rossi")).toBe("Giulia R.");
    expect(shortCustomerName("Giulia", "")).toBe("Giulia");
    expect(shortCustomerName("", "")).toBeNull();
  });
});
