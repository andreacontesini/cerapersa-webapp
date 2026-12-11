import type { Metadata } from "next";
import { ProductionPage } from "../production-page";

export const metadata: Metadata = { title: "Produzione spray" };

export default function ProduzioneSprayPage() {
  return <ProductionPage kind="spray" />;
}
