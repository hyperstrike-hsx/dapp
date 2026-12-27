import { zombieAssets } from "./zombieAssets.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react(), zombieAssets()],
  server: { port: 1337, strictPort: true, proxy: { "/v1": "http://127.0.0.1:8787" } },
  preview: { port: 1337, strictPort: true },
  // Species are lazy ES modules, including inside the meshing worker.
  worker: { format: "es" },
  optimizeDeps: { exclude: ["procedural-animals"] },
  build: { target: "es2022" },
});
