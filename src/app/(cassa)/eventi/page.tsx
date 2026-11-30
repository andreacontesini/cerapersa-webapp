import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

export const metadata: Metadata = { title: "Eventi" };

export default function EventiPage() {
  return (
    <ComingSoon
      title="Eventi"
      text="Qui creerai il mercatino (nome e data) e lo chiuderai a fine giornata. Disponibile dallo Step 4."
    />
  );
}
