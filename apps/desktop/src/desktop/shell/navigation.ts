import {
  CircleDot,
  ListOrdered,
  Settings,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut: string;
  /** Rotas internas que também acendem este item (ex.: detalhe da partida → Partidas). */
  matches: (pathname: string) => boolean;
}

export const mainNav: NavItem[] = [
  {
    to: "/",
    label: "Partidas",
    icon: CircleDot,
    shortcut: "Ctrl+1",
    matches: (p) => p === "/" || p.startsWith("/partidas/"),
  },
  {
    to: "/classificacao",
    label: "Classificação",
    icon: ListOrdered,
    shortcut: "Ctrl+2",
    matches: (p) => p.startsWith("/classificacao") || p.startsWith("/times/"),
  },
  {
    to: "/palpites",
    label: "Palpites",
    icon: Target,
    shortcut: "Ctrl+3",
    matches: (p) => p.startsWith("/palpites"),
  },
  {
    to: "/ligas",
    label: "Ligas",
    icon: Trophy,
    shortcut: "Ctrl+4",
    matches: (p) => p.startsWith("/ligas"),
  },
];

export const settingsNav: NavItem = {
  to: "/configuracoes",
  label: "Configurações",
  icon: Settings,
  shortcut: "Ctrl+,",
  matches: (p) => p.startsWith("/configuracoes"),
};

export function routeTitle(pathname: string) {
  if (pathname.startsWith("/partidas/"))
    return "Partidas › Detalhes da partida";
  if (pathname.startsWith("/times/")) return "Classificação › Time";
  return (
    [...mainNav, settingsNav].find((item) => item.matches(pathname))?.label ??
    "FootStats"
  );
}
