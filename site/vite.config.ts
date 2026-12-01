import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  // three.js is most of the bundle (about 200 kB gzipped); that's expected
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: { input: { main: resolve(__dirname, "index.html"), hood: resolve(__dirname, "under-the-hood/index.html") } },
  },
});
