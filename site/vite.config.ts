import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // three.js is most of the bundle (about 200 kB gzipped); that's expected
  build: { chunkSizeWarningLimit: 1000 },
});
