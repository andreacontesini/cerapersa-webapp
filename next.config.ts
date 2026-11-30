import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
