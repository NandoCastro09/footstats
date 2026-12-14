import { NavLink, useLocation } from "react-router-dom";
import { useMatches } from "@web/hooks/useApi";
import { useLeague } from "@web/league/leagueContext";
import { cn } from "@web/lib/cn";
import { mainNav, settingsNav, type NavItem } from "./navigation";

function SidebarLink({ item, badge }: { item: NavItem; badge?: number }) {
  const { pathname } = useLocation();
  const active = item.matches(pathname);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      title={`${item.label} (${item.shortcut})`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
        active
          ? "bg-primary-light text-lime"
          : "text-ink-soft hover:bg-surface hover:text-ink"
      )}
    >
      {active && (
        <span
          className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-lime"
          aria-hidden="true"
        />
      )}
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="flex-1 truncate">{item.label}</span>
      {badge ? (
        <span className="flex items-center gap-1 rounded-full bg-live-light px-1.5 text-[11px] font-bold text-live-text">
          <span
            className="h-1.5 w-1.5 animate-live-pulse rounded-full bg-live"
            aria-hidden="true"
          />
          {badge}
        </span>
      ) : (
        <kbd className="hidden font-sans text-[10px] text-muted/70 group-hover:inline">
          {item.shortcut}
        </kbd>
      )}
    </NavLink>
  );
}

/** Navegação lateral fixa, como em programas de desktop. */
export default function Sidebar() {
  const { code } = useLeague();
  // Contador de jogos ao vivo ao lado de "Partidas" (atualiza junto com o resto do app).
  const { data: live } = useMatches({ competition: code, status: "live" });

  return (
    <nav
      aria-label="Principal"
      className="flex w-56 shrink-0 flex-col gap-1 border-r border-line bg-surface-2 p-2"
    >
      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-label text-muted">
        Navegação
      </p>
      {mainNav.map((item) => (
        <SidebarLink
          key={item.to}
          item={item}
          badge={item.to === "/" ? live?.length : undefined}
        />
      ))}
      <div className="mt-auto border-t border-line pt-2">
        <SidebarLink item={settingsNav} />
      </div>
    </nav>
  );
}
