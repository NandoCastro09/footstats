import { ChevronDown } from "lucide-react";
import { useLeague } from "@web/league/leagueContext";

/** Seletor de liga compacto na barra de título (mesmo contexto de liga do site). */
export default function LeagueSwitcher() {
  const { code, competition, competitions, setLeague } = useLeague();

  return (
    <label
      className="app-no-drag relative flex h-8 items-center"
      title="Trocar de liga"
    >
      <span className="sr-only">Liga</span>
      {competition && (
        <span className="pointer-events-none absolute left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#F4F6F1] p-0.5">
          <img
            src={competition.emblem}
            alt=""
            className="h-full w-full object-contain"
          />
        </span>
      )}
      <select
        value={code}
        onChange={(event) => setLeague(event.target.value)}
        className="h-8 w-64 cursor-pointer appearance-none truncate rounded-md border border-line-strong bg-surface pl-9 pr-8 text-sm font-medium text-ink outline-none transition-colors hover:border-lime focus-visible:border-lime"
      >
        {competitions.length === 0 && (
          <option value={code}>Carregando ligas…</option>
        )}
        {competitions.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name} · {c.season}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 h-4 w-4 text-muted"
        aria-hidden="true"
      />
    </label>
  );
}
