import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets unit tests import app code through the same "@/..." alias as Next.js.
// Every unit test under src/ runs. Playwright specs live in tests/ and are not collected.
// src/ui/room-identity.test.ts uses node:test and runs first in `npm run test:unit`.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: ["src/ui/room-identity.test.ts", "node_modules/**"],
  },
});
