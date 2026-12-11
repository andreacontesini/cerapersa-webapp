import type { Metadata } from "next";
import { ProductionPage } from "../production-page";

export const metadata: Metadata = { title: "Produzione candele" };

export default function ProduzioneCandelePage() {
  return <ProductionPage kind="candela" />;
}
