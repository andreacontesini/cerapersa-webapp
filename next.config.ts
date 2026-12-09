import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La pagina Costi si chiama Margini (Step 42): i collegamenti salvati portano alla nuova
  async redirects() {
    return [{ source: "/costi", destination: "/margini", permanent: true }];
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
