import { defineConfig } from "vite";

export default defineConfig({
  define: { "process.env": {} },
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
