import { Menu } from "lucide-react";
import { useLocation } from "react-router-dom";
import LeagueSwitcher from "./LeagueSwitcher";
import { routeTitle } from "./navigation";

/**
 * Barra de título do app. A área toda arrasta a janela (app-region: drag); botões e
 * campos ficam "no-drag". Os botões minimizar/maximizar/fechar são do próprio Windows
 * (titleBarOverlay no processo principal), por isso a margem à direita.
 */
export default function TitleBar() {
  const { pathname } = useLocation();

  return (
    <header
      className="app-drag flex h-11 shrink-0 items-center gap-3 border-b border-line bg-surface-2 pl-2"
      style={{
        paddingRight:
          "calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 12px)",
      }}
    >
      <button
        type="button"
        className="app-no-drag flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink"
        title="Menu (Arquivo, Ir para, Exibir, Ajuda)"
        aria-label="Abrir menu do aplicativo"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          window.footstats?.popupMenu(rect.left, rect.bottom + 2);
        }}
      >
        <Menu className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="flex items-center gap-2">
        <img
          src="./icon.png"
          alt=""
          width={20}
          height={20}
          className="h-5 w-5 rounded"
        />
        <span className="font-display text-[17px] font-bold uppercase tracking-wide text-ink">
          Foot<span className="text-lime">Stats</span>
        </span>
      </div>

      <span className="text-sm text-muted" aria-hidden="true">
        /
      </span>
      <span className="truncate text-sm font-medium text-ink-soft">
        {routeTitle(pathname)}
      </span>

      <div className="ml-auto">
        <LeagueSwitcher />
      </div>
    </header>
  );
}
