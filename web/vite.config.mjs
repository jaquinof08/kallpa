import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Render no instala Node: el resultado se guarda en el repositorio y FastAPI lo entrega.
// assetsInlineLimit 0: la política de seguridad (CSP) no acepta fuentes incrustadas.
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/static/nueva/" : "/",
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:8000", "/sistema": "http://127.0.0.1:8000", "/static": "http://127.0.0.1:8000" } },
  build: { outDir: "../kallpa/web/static/nueva", emptyOutDir: true, assetsInlineLimit: 0 },
}));
