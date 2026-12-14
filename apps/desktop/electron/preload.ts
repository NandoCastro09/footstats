import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { AppRoute, DesktopBridge } from "../shared/contract";

function subscribe<T>(channel: string, listener: (payload: T) => void) {
  const handler = (_event: IpcRendererEvent, payload: T) => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

// Ponte segura: a interface só enxerga estas funções, nunca o ipcRenderer inteiro.
const bridge: DesktopBridge = {
  request: (request) => ipcRenderer.invoke("api:request", request),
  getSettings: () => ipcRenderer.invoke("settings:get"),
  updateSettings: (patch) => ipcRenderer.invoke("settings:update", patch),
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  confirm: (options) => ipcRenderer.invoke("dialog:confirm", options),
  popupMenu: (x, y) => ipcRenderer.send("menu:popup", { x, y }),
  onNavigate: (listener) => subscribe<AppRoute>("app:navigate", listener),
};

contextBridge.exposeInMainWorld("footstats", bridge);
