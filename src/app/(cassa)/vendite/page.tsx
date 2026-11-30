import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Vendite" };

export default function VenditePage() {
  return (
    <ComingSoon
      title="Vendite"
      text="Qui vedrai le vendite dell'evento e potrai annullarle. Disponibile dallo Step 10."
    />
  );
}
