import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Carico" };

export default function CaricoPage() {
  return (
    <ComingSoon
      title="Carico"
      text="Qui indicherai quanti pezzi di ogni prodotto porti al mercatino. Disponibile dallo Step 5."
    />
  );
}
