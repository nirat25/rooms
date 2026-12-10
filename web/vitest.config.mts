import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Lets unit tests import app code through the same "@/..." alias as Next.js.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
