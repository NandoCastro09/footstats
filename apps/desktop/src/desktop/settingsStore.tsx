import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { queryClient } from "@web/lib/queryClient";
import type { AppInfo, DesktopSettings } from "../../shared/contract";

interface DesktopContextValue {
  settings: DesktopSettings | null;
  info: AppInfo | null;
  update(patch: Partial<DesktopSettings>): Promise<DesktopSettings>;
}

const DesktopContext = createContext<DesktopContextValue | null>(null);

/** Configurações ficam no processo principal (arquivo em %APPDATA%); aqui só espelhamos. */
export function DesktopProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [info, setInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void window.footstats?.getSettings().then(setSettings);
    void window.footstats?.getAppInfo().then(setInfo);
  }, []);

  const update = useCallback(async (patch: Partial<DesktopSettings>) => {
    if (!window.footstats)
      throw new Error("Ponte com o Electron indisponível.");
    const next = await window.footstats.updateSettings(patch);
    setSettings(next);
    // Mudou o servidor ou a simulação: descarta o cache e busca tudo de novo.
    await queryClient.resetQueries();
    return next;
  }, []);

  return (
    <DesktopContext.Provider value={{ settings, info, update }}>
      {children}
    </DesktopContext.Provider>
  );
}

export function useDesktop() {
  const value = useContext(DesktopContext);
  if (!value)
    throw new Error("useDesktop precisa estar dentro de <DesktopProvider>.");
  return value;
}
