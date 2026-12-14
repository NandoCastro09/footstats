import { app, screen, type BrowserWindow, type Rectangle } from "electron";
import fs from "node:fs";
import path from "node:path";

// Tamanho, posição e "maximizada" da janela, em %APPDATA%/FootStats Desktop/window-state.json.
// O app reabre do jeito que o usuário deixou, como um programa instalado.

interface WindowState {
  bounds: Rectangle;
  maximized: boolean;
}

const DEFAULT_SIZE = { width: 1360, height: 860 };
const file = () => path.join(app.getPath("userData"), "window-state.json");

/** Só reaproveita a posição salva se ela ainda cabe em algum monitor conectado. */
function isVisible(bounds: Rectangle) {
  return screen.getAllDisplays().some(({ workArea }) => {
    const x = Math.max(bounds.x, workArea.x);
    const y = Math.max(bounds.y, workArea.y);
    const right = Math.min(
      bounds.x + bounds.width,
      workArea.x + workArea.width
    );
    const bottom = Math.min(
      bounds.y + bounds.height,
      workArea.y + workArea.height
    );
    return right - x >= 200 && bottom - y >= 100;
  });
}

export function loadWindowState(): {
  bounds: Partial<Rectangle>;
  maximized: boolean;
} {
  try {
    const saved = JSON.parse(fs.readFileSync(file(), "utf8")) as WindowState;
    if (saved?.bounds && isVisible(saved.bounds)) return saved;
  } catch {
    // Primeira execução: tamanho padrão, centralizada.
  }
  return { bounds: DEFAULT_SIZE, maximized: false };
}

export function trackWindowState(window: BrowserWindow) {
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    if (window.isDestroyed() || window.isMinimized()) return;
    const state: WindowState = {
      // Maximizada: guarda o tamanho "normal" para quando o usuário restaurar.
      bounds: window.isMaximized()
        ? window.getNormalBounds()
        : window.getBounds(),
      maximized: window.isMaximized(),
    };
    try {
      fs.mkdirSync(path.dirname(file()), { recursive: true });
      fs.writeFileSync(file(), JSON.stringify(state));
    } catch {
      // Sem permissão de escrita: só não lembra a posição.
    }
  };
  const debounced = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  window.on("resize", debounced);
  window.on("move", debounced);
  window.on("maximize", save);
  window.on("unmaximize", save);
  window.on("close", save);
}
