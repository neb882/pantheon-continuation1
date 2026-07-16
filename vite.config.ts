import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative asset URLs work for both user sites and /repository/ project sites.
  base: "./",
  plugins: [react()],
  build: {
    emptyOutDir: true,
    target: "es2022",
  },
});
