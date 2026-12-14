import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  shell,
} from "electron";
import path from "node:path";
import type { AppInfo, ConfirmOptions } from "../shared/contract";
import { apiRequest } from "./http";
import { buildMenu } from "./menu";
import {
  DEFAULT_API_URL,
  getSettings,
  LOCAL_API_URL,
  updateSettings,
} from "./settings";
import { loadWindowState, trackWindowState } from "./window-state";

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
/** Altura da barra de título desenhada pela interface (src/desktop/shell/TitleBar.tsx). */
const TITLE_BAR_HEIGHT = 44;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    ...state.bounds,
    minWidth: 1100,
    minHeight: 680,
    title: "FootStats",
    backgroundColor: "#0A0D0B",
    show: false,
    // Barra de título própria (com logo, liga e status), mas com os botões nativos do Windows
    // de minimizar, maximizar e fechar desenhados pelo sistema por cima dela.
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: "#0E1310",
      symbolColor: "#B4BEB5",
      height: TITLE_BAR_HEIGHT,
    },
    // Em dev o ícone vem de public/; no app empacotado, o Vite já o copiou para dist/.
    icon: path.join(
      __dirname,
      app.isPackaged ? "../../dist/icon.png" : "../../public/icon.png",
    ),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      // Segurança: a interface não tem acesso ao Node; só ao que o preload expõe.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  trackWindowState(mainWindow);

  mainWindow.once("ready-to-show", () => {
    if (state.maximized) mainWindow?.maximize();
    mainWindow?.show();
  });
  mainWindow.on("closed", () => (mainWindow = null));

  // Links externos abrem no navegador padrão; a janela do app nunca sai da interface.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (DEV_SERVER_URL && url.startsWith(DEV_SERVER_URL)) return;
    event.preventDefault();
  });

  if (DEV_SERVER_URL) {
    void mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../../dist/index.html"));
  }
}

function registerIpc() {
  ipcMain.handle("api:request", (_event, request: unknown) =>
    apiRequest(request)
  );
  ipcMain.handle("settings:get", () => getSettings());
  ipcMain.handle("settings:update", (_event, patch: unknown) =>
    updateSettings(patch)
  );
  ipcMain.handle("app:info", (): AppInfo => ({
    version: app.getVersion(),
    defaultApiUrl: DEFAULT_API_URL,
    localApiUrl: LOCAL_API_URL,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  }));

  // Caixa de confirmação nativa do Windows (ex.: antes de excluir um palpite).
  ipcMain.handle("dialog:confirm", async (event, options: ConfirmOptions) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    const box = {
      type: "warning" as const,
      title: String(options?.title ?? "Confirmar"),
      message: String(options?.message ?? ""),
      detail: options?.detail ? String(options.detail) : undefined,
      buttons: [String(options?.confirmLabel ?? "Confirmar"), "Cancelar"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    };
    const { response } = window
      ? await dialog.showMessageBox(window, box)
      : await dialog.showMessageBox(box);
    return response === 0;
  });

  // O menu nativo fica escondido (barra de título própria); o botão ☰ da interface abre ele.
  ipcMain.on("menu:popup", (event, position: { x: number; y: number }) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    Menu.getApplicationMenu()?.popup({
      window,
      x: Math.round(Number(position?.x) || 0),
      y: Math.round(Number(position?.y) || TITLE_BAR_HEIGHT),
    });
  });
}

// Uma instância só: abrir o atalho de novo traz a janela existente para frente.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  // Nome e ícone corretos nas notificações e na barra de tarefas do Windows.
  app.setAppUserModelId("com.footstats.desktop");
  nativeTheme.themeSource = "dark";

  void app.whenReady().then(() => {
    registerIpc();
    Menu.setApplicationMenu(
      buildMenu(() => mainWindow, Boolean(DEV_SERVER_URL))
    );
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
