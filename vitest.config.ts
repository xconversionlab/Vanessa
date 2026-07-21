import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // src/lib/ai/claude.ts imports "server-only", which throws when
      // resolved outside Next's react-server condition. Alias it to an
      // empty module so the transport layer is testable in Node.
      "server-only": path.resolve(__dirname, "./src/test/server-only-stub.ts"),
    },
  },
});
