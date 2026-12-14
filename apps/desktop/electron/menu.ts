import {
  app,
  dialog,
  Menu,
  shell,
  type BrowserWindow,
  type MenuItemConstructorOptions,
} from "electron";
import type { AppRoute } from "../shared/contract";

const SITE_URL = "https://footstats-beige.vercel.app";

/** Menu nativo da janela. Os itens mandam eventos para a interface via IPC. */
export function buildMenu(
  getWindow: () => BrowserWindow | null,
  isDev: boolean
) {
  const send = (channel: string, payload?: unknown) => () =>
    getWindow()?.webContents.send(channel, payload);
  const navigate = (route: AppRoute) => send("app:navigate", route);

  const template: MenuItemConstructorOptions[] = [
    {
      label: "Arquivo",
      submenu: [
        {
          label: "Novo palpite",
          accelerator: "CmdOrCtrl+N",
          click: navigate("/palpites"),
        },
        {
          label: "Configurações",
          accelerator: "CmdOrCtrl+,",
          click: navigate("/configuracoes"),
        },
        { type: "separator" },
        { label: "Sair", role: "quit" },
      ],
    },
    {
      label: "Ir para",
      submenu: [
        { label: "Partidas", accelerator: "CmdOrCtrl+1", click: navigate("/") },
        {
          label: "Classificação",
          accelerator: "CmdOrCtrl+2",
          click: navigate("/classificacao"),
        },
        {
          label: "Palpites",
          accelerator: "CmdOrCtrl+3",
          click: navigate("/palpites"),
        },
        {
          label: "Ligas",
          accelerator: "CmdOrCtrl+4",
          click: navigate("/ligas"),
        },
        { type: "separator" },
        {
          label: "Voltar",
          accelerator: "Alt+Left",
          click: () => getWindow()?.webContents.navigationHistory.goBack(),
        },
        {
          label: "Avançar",
          accelerator: "Alt+Right",
          click: () => getWindow()?.webContents.navigationHistory.goForward(),
        },
      ],
    },
    {
      label: "Exibir",
      submenu: [
        { label: "Recarregar", role: "reload" },
        { label: "Tela cheia", role: "togglefullscreen" },
        { type: "separator" },
        { label: "Aumentar zoom", role: "zoomIn" },
        { label: "Diminuir zoom", role: "zoomOut" },
        { label: "Zoom padrão", role: "resetZoom" },
        ...(isDev
          ? [
              { type: "separator" as const },
              {
                label: "Ferramentas do desenvolvedor",
                role: "toggleDevTools" as const,
              },
            ]
          : []),
      ],
    },
    {
      label: "Ajuda",
      submenu: [
        {
          label: "Abrir o site do FootStats",
          click: () => void shell.openExternal(SITE_URL),
        },
        {
          label: "Sobre",
          click: () => {
            const window = getWindow();
            const options = {
              type: "info" as const,
              title: "Sobre o FootStats Desktop",
              message: `FootStats Desktop ${app.getVersion()}`,
              detail:
                "Partidas, classificação, times e palpites de futebol.\n" +
                `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
            };
            void (window
              ? dialog.showMessageBox(window, options)
              : dialog.showMessageBox(options));
          },
        },
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}
