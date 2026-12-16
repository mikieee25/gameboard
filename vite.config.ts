import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": "http://localhost:3000",
      "/live": { target: "ws://localhost:3000", ws: true },
    },
  },
});
