import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import webTailwindConfig from "../web/tailwind.config.js";

const desktopDir = fileURLToPath(new URL(".", import.meta.url));
const webDir = path.resolve(desktopDir, "../web");
const webSrc = path.join(webDir, "src");

// A interface vem do site (apps/web/src). Só o transporte HTTP é trocado:
// fetch direto (site) → IPC com o processo principal do Electron (desktop).
const PLATFORM_OVERRIDES: Record<string, string> = {
  [path.join(webSrc, "services", "transport.ts")]: path.join(desktopDir, "src", "platform", "transport.ts"),
};

function platformOverrides(): Plugin {
  return {
    name: "footstats-platform-overrides",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!importer) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved) return null;
      return PLATFORM_OVERRIDES[path.normalize(resolved.id)] ?? null;
    },
  };
}

// No app empacotado a interface não acessa a rede: tudo passa pelo processo principal (IPC).
// Por isso connect-src é 'none'. Imagens (escudos, fotos) vêm de https.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' https: data:",
  "connect-src 'none'",
].join("; ");

// Só no build: em desenvolvimento o Vite precisa de scripts inline (hot reload).
function contentSecurityPolicy(): Plugin {
  return {
    name: "footstats-csp",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

export default defineConfig({
  // Caminhos relativos: o app empacotado abre o index.html via file://.
  base: "./",
  plugins: [platformOverrides(), react(), contentSecurityPolicy()],
  resolve: {
    alias: { "@web": webSrc },
    // Uma cópia só destas bibliotecas (as do desktop), senão o React e o react-query
    // do site e do desktop seriam instâncias diferentes e os contextos não se enxergariam.
    dedupe: [
      "react",
      "react-dom",
      "react-router-dom",
      "@tanstack/react-query",
      "@tanstack/react-query-persist-client",
      "lucide-react",
    ],
  },
  css: {
    postcss: {
      plugins: [
        tailwindcss({
          ...webTailwindConfig,
          content: [path.join(webDir, "index.html"), `${webSrc}/**/*.{ts,tsx}`, `${desktopDir}src/**/*.{ts,tsx}`],
        }),
        autoprefixer(),
      ],
    },
  },
  define: {
    "import.meta.env.VITE_BUILD_ID": JSON.stringify(String(Date.now())),
  },
  build: { outDir: "dist", emptyOutDir: true },
  server: { port: 5174, strictPort: true, fs: { allow: [path.resolve(desktopDir, "../..")] } },
});
