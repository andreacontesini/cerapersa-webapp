import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Collegamenti salvati alle pagine degli Step 42-43, sostituite dallo Step 44
  async redirects() {
    return [
      { source: "/costi", destination: "/statistiche", permanent: true },
      { source: "/margini", destination: "/statistiche", permanent: true },
      { source: "/fragranze", destination: "/magazzino", permanent: true },
      { source: "/produzione", destination: "/produzione/candele", permanent: true },
      { source: "/produzione/lista", destination: "/lista-spesa/stampa", permanent: true },
    ];
  },
  // cacheComponents e partialPrefetching disattivati: non ancora supportati da OpenNext su Cloudflare
  // e non necessari (la cassa mostra sempre dati in tempo reale da WooCommerce).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

// In sviluppo (next dev) rende disponibili i binding Cloudflare, come il database D1 locale
void initOpenNextCloudflareForDev();
