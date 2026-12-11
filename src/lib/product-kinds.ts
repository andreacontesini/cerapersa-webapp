/** Tipo di prodotto di una formula (Step 43): serve a proporre solo le fragranze adatte. */
export const PRODUCT_KINDS = ["candela", "spray", "altro"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];

export const KIND_LABELS: Record<ProductKind, string> = {
  candela: "Candela",
  spray: "Spray",
  altro: "Altro",
};

export const isProductKind = (v: unknown): v is ProductKind =>
  typeof v === "string" && (PRODUCT_KINDS as readonly string[]).includes(v);
