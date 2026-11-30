import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    // Logica di business pura: ambiente Node. I test dei componenti (jsdom) si aggiungono allo Step 6.
    environment: "node",
    include: ["src/**/*.test.ts"],
    // "server-only" lancia un errore fuori da Next.js: nei test lo sostituiamo con un modulo vuoto.
    alias: { "server-only": new URL("./src/test/empty.ts", import.meta.url).pathname },
  },
});
