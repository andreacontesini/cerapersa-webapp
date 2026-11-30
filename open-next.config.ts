import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Nessuna cache incrementale (R2): la cassa mostra sempre dati in tempo reale da WooCommerce.
export default defineCloudflareConfig();
