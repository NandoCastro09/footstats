/// <reference types="vite/client" />
import type { DesktopBridge } from "../shared/contract";

declare global {
  interface Window {
    /** Exposto pelo preload (electron/preload.ts). Ausente se a página abrir fora do Electron. */
    footstats?: DesktopBridge;
  }
}
