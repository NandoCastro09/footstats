// Desenvolvimento: compila o processo principal, sobe o Vite e abre o Electron.
// `node scripts/dev.mjs --prod` abre o build de produção (dist/) sem o Vite.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const prod = process.argv.includes("--prod");

const tsc = spawnSync(process.execPath, [require.resolve("typescript/bin/tsc"), "-p", "electron/tsconfig.json"], {
  cwd: root,
  stdio: "inherit",
});
if (tsc.status !== 0) process.exit(tsc.status ?? 1);

let server = null;
const env = { ...process.env };
// Terminais do VS Code às vezes herdam esta variável, que faz o Electron rodar como Node puro.
delete env.ELECTRON_RUN_AS_NODE;

if (!prod) {
  const { createServer } = await import("vite");
  server = await createServer({ root });
  await server.listen();
  env.VITE_DEV_SERVER_URL = server.resolvedUrls.local[0];
  console.log(`Vite em ${env.VITE_DEV_SERVER_URL}`);
}

const electron = spawn(require("electron"), ["."], { cwd: root, env, stdio: "inherit" });
electron.on("exit", async (code) => {
  await server?.close();
  process.exit(code ?? 0);
});
