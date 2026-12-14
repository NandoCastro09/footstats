import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  Target,
} from "lucide-react";
import EmptyState from "@web/components/EmptyState";
import ErrorState from "@web/components/ErrorState";
import TeamCrest from "@web/components/TeamCrest";
import { MatchListSkeleton } from "@web/components/skeletons/PageSkeletons";
import { useMatches, useRounds } from "@web/hooks/useApi";
import { usePageTitle } from "@web/hooks/usePageTitle";
import { useLeague } from "@web/league/leagueContext";
import { cn } from "@web/lib/cn";
import { dayKey, formatDayHeading, formatTime } from "@web/lib/format";
import { ApiError } from "@web/services/api";
import type { Match, MatchStatus, Round } from "@web/types";
import PageHeader, { ToolButton } from "../components/PageHeader";

type StatusFilter = MatchStatus | "all";

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "live", label: "Ao vivo" },
  { value: "scheduled", label: "Agendadas" },
  { value: "finished", label: "Encerradas" },
];

function parseStatus(value: string | null): StatusFilter {
  return value === "live" || value === "scheduled" || value === "finished"
    ? value
    : "all";
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const dayMonth = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Sao_Paulo",
});

function roundLabel(round: Round) {
  const start = dayMonth.format(new Date(round.start));
  const end = dayMonth.format(new Date(round.end));
  const dates = start === end ? start : `${start} – ${end}`;
  const state =
    round.live > 0
      ? "ao vivo"
      : round.finished === round.total
        ? "encerrada"
        : round.finished === 0
          ? "a jogar"
          : `${round.finished}/${round.total} jogos`;
  return `Rodada ${round.round} · ${dates} · ${state}`;
}

function groupByDay(matches: Match[]) {
  const days = new Map<string, Match[]>();
  for (const match of matches) {
    const key = dayKey(match.kickoff);
    days.set(key, [...(days.get(key) ?? []), match]);
  }
  return [...days.values()];
}

function Score({ match }: { match: Match }) {
  if (match.status === "scheduled") {
    return (
      <span className="font-display text-lg font-bold tabular-nums text-muted">
        {formatTime(match.kickoff)}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "rounded-md px-2.5 py-0.5 font-display text-xl font-bold tabular-nums",
        match.status === "live"
          ? "bg-live-light text-live-text"
          : "bg-surface-2 text-ink"
      )}
    >
      {match.homeScore} <span className="text-muted">–</span> {match.awayScore}
    </span>
  );
}

function StatusCell({ match }: { match: Match }) {
  if (match.status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-live-text">
        <span
          className="h-2 w-2 animate-live-pulse rounded-full bg-live"
          aria-hidden="true"
        />
        {match.minute != null ? `${match.minute}'` : "Ao vivo"}
      </span>
    );
  }
  if (match.status === "finished")
    return (
      <span className="text-xs font-semibold uppercase text-muted">
        Encerrado
      </span>
    );
  return (
    <span className="text-xs font-semibold uppercase text-ink-soft">
      Agendado
    </span>
  );
}

function MatchRow({ match }: { match: Match }) {
  const navigate = useNavigate();
  const open = () => navigate(`/partidas/${match.id}`);
  const winner =
    match.status === "finished" &&
    match.homeScore !== null &&
    match.awayScore !== null
      ? Math.sign(match.homeScore - match.awayScore)
      : null;

  return (
    <li
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter") open();
      }}
      aria-label={`${match.homeTeam.name} x ${match.awayTeam.name}: abrir detalhes`}
      className="group grid h-14 cursor-default grid-cols-[88px_minmax(0,1fr)_96px_minmax(0,1fr)_150px] items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-surface focus-visible:bg-surface focus-visible:outline-none"
    >
      <StatusCell match={match} />
      <span className="flex min-w-0 items-center justify-end gap-2.5">
        <span
          className={cn(
            "truncate font-semibold",
            winner === -1 ? "text-muted" : "text-ink"
          )}
        >
          {match.homeTeam.name}
        </span>
        <TeamCrest team={match.homeTeam} size="sm" className="h-7 w-7" />
      </span>
      <span className="flex justify-center">
        <Score match={match} />
      </span>
      <span className="flex min-w-0 items-center gap-2.5">
        <TeamCrest team={match.awayTeam} size="sm" className="h-7 w-7" />
        <span
          className={cn(
            "truncate font-semibold",
            winner === 1 ? "text-muted" : "text-ink"
          )}
        >
          {match.awayTeam.name}
        </span>
      </span>
      <span className="flex items-center justify-end gap-2">
        {match.rescheduled && (
          <span
            className="rounded bg-warning-light px-1.5 py-0.5 text-[10px] font-bold uppercase text-warning-text"
            title="Jogo remarcado para fora das datas da rodada"
          >
            {match.rescheduled === "postponed" ? "Adiado" : "Antecipado"}
          </span>
        )}
        {match.status === "scheduled" && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              navigate(`/palpites?partida=${match.id}`);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong px-2 text-xs font-semibold text-ink-soft opacity-0 transition-opacity hover:border-lime hover:text-lime focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Target className="h-3.5 w-3.5" aria-hidden="true" /> Palpitar
          </button>
        )}
      </span>
    </li>
  );
}

/**
 * Partidas por rodada. A rodada vem da URL (?rodada=), e por padrão é a atual calculada
 * pela API (GET /api/rounds). Busca e filtro de status são feitos aqui, na lista da rodada.
 */
export default function MatchesView() {
  usePageTitle("Partidas");
  const [params, setParams] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const { code, competition } = useLeague();

  const rounds = useRounds(code);
  const roundList = rounds.data?.rounds ?? [];
  const requested = Number(params.get("rodada"));
  const selected =
    roundList.find((round) => round.round === requested)?.round ??
    rounds.data?.currentRound ??
    roundList[0]?.round;
  const index = roundList.findIndex((round) => round.round === selected);

  const status = parseStatus(params.get("status"));
  const search = params.get("q") ?? "";

  const matchesQuery = useMatches({ competition: code, round: selected });
  const waitingRound = selected === undefined && rounds.isPending;
  // Servidor com a API antiga (sem GET /api/rounds): mostra os jogos em destaque, como antes.
  const roundsOutdated =
    rounds.error instanceof ApiError && rounds.error.status === 404;
  const loading =
    waitingRound || matchesQuery.isPending || matchesQuery.isPlaceholderData;

  function setParam(key: string, value: string | undefined) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );
  }

  const goTo = (round: number | undefined) =>
    setParam("rodada", round ? String(round) : undefined);
  const prev = index > 0 ? roundList[index - 1].round : undefined;
  const next =
    index >= 0 && index < roundList.length - 1
      ? roundList[index + 1].round
      : undefined;

  // Atalhos de teclado: Ctrl+F busca, Ctrl+←/→ troca de rodada.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!event.ctrlKey) return;
      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (event.key === "ArrowLeft" && prev) {
        event.preventDefault();
        goTo(prev);
      } else if (event.key === "ArrowRight" && next) {
        event.preventDefault();
        goTo(next);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const all = useMemo(
    () => (matchesQuery.isPlaceholderData ? [] : (matchesQuery.data ?? [])),
    [matchesQuery.data, matchesQuery.isPlaceholderData]
  );
  const counts = useMemo(() => {
    const count = (s: MatchStatus) =>
      all.filter((match) => match.status === s).length;
    return {
      all: all.length,
      live: count("live"),
      scheduled: count("scheduled"),
      finished: count("finished"),
    };
  }, [all]);
  const visible = useMemo(() => {
    const term = normalize(search.trim());
    return all.filter(
      (match) =>
        (status === "all" || match.status === status) &&
        (!term ||
          [
            match.homeTeam.name,
            match.homeTeam.shortName,
            match.awayTeam.name,
            match.awayTeam.shortName,
          ].some((name) => normalize(name).includes(term)))
    );
  }, [all, status, search]);

  const current = rounds.data?.currentRound;
  const selectedInfo = roundList[index];

  return (
    <>
      <PageHeader
        title={selected ? `Rodada ${selected}` : "Partidas"}
        subtitle={
          <>
            {competition
              ? `${competition.name} ${competition.season}`
              : "Carregando liga…"}
            {selectedInfo &&
              ` · ${roundLabel(selectedInfo).split(" · ").slice(1).join(" · ")}`}
            {current !== undefined &&
              current !== null &&
              selected !== current &&
              ` · rodada atual: ${current}`}
          </>
        }
        actions={
          <>
            <div className="relative w-60">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                aria-label="Buscar time nesta rodada"
                placeholder="Buscar time (Ctrl+F)"
                value={search}
                maxLength={50}
                onChange={(event) =>
                  setParam("q", event.target.value || undefined)
                }
                className="h-8 w-full rounded-md border border-line-strong bg-surface pl-8 pr-2 text-sm text-ink placeholder:text-muted focus:border-lime focus:outline-none"
              />
            </div>
            <ToolButton
              onClick={() => {
                void rounds.refetch();
                void matchesQuery.refetch();
              }}
              disabled={matchesQuery.isFetching}
              title="Atualizar (F5 recarrega a janela)"
            >
              {matchesQuery.isFetching ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              Atualizar
            </ToolButton>
          </>
        }
        toolbar={
          <>
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Escolher rodada"
            >
              <ToolButton
                onClick={() => goTo(prev)}
                disabled={!prev}
                title="Rodada anterior (Ctrl+←)"
                aria-label="Rodada anterior"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </ToolButton>
              <select
                aria-label="Rodada"
                value={selected ?? ""}
                disabled={roundList.length === 0}
                onChange={(event) => goTo(Number(event.target.value))}
                className="h-8 w-[330px] rounded-md border border-line-strong bg-surface px-2 text-sm text-ink focus:border-lime focus:outline-none"
              >
                {roundList.length === 0 && (
                  <option value="">
                    {rounds.isError
                      ? "Rodadas indisponíveis"
                      : "Carregando rodadas…"}
                  </option>
                )}
                {roundList.map((round) => (
                  <option key={round.round} value={round.round}>
                    {roundLabel(round)}
                    {round.round === current ? " (atual)" : ""}
                  </option>
                ))}
              </select>
              <ToolButton
                onClick={() => goTo(next)}
                disabled={!next}
                title="Próxima rodada (Ctrl+→)"
                aria-label="Próxima rodada"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </ToolButton>
              <ToolButton
                onClick={() => goTo(undefined)}
                disabled={!current || selected === current}
              >
                Atual
              </ToolButton>
            </div>

            <div
              className="flex items-center gap-1"
              role="radiogroup"
              aria-label="Status da partida"
            >
              {statusOptions.map((option) => (
                <ToolButton
                  key={option.value}
                  role="radio"
                  aria-checked={status === option.value}
                  active={status === option.value}
                  onClick={() =>
                    setParam(
                      "status",
                      option.value === "all" ? undefined : option.value
                    )
                  }
                >
                  {option.value === "live" && (
                    <span
                      className="h-2 w-2 animate-live-pulse rounded-full bg-live"
                      aria-hidden="true"
                    />
                  )}
                  {option.label}
                  {!loading && (
                    <span className="text-xs text-muted">
                      {counts[option.value]}
                    </span>
                  )}
                </ToolButton>
              ))}
            </div>
          </>
        }
      />

      <div className="px-6 py-5">
        {rounds.isError && !matchesQuery.isError && (
          <p className="mb-4 rounded-md border border-warning/40 bg-warning-light px-3 py-2 text-sm text-warning-text">
            {roundsOutdated ? (
              <>
                Este servidor ainda usa a versão antiga da API, sem a lista de
                rodadas. Mostrando os jogos em destaque; para escolher a rodada,
                publique a API atualizada ou use a API local em Configurações.
              </>
            ) : (
              <>
                Não foi possível carregar a lista de rodadas; mostrando os jogos
                em destaque.{" "}
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => rounds.refetch()}
                >
                  Tentar de novo
                </button>
              </>
            )}
          </p>
        )}
        {loading && !matchesQuery.isError ? (
          <MatchListSkeleton rows={6} />
        ) : matchesQuery.isError ? (
          <ErrorState
            error={matchesQuery.error}
            onRetry={() => {
              void rounds.refetch();
              void matchesQuery.refetch();
            }}
            retrying={matchesQuery.isFetching || rounds.isFetching}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={
              <CalendarX2 className="h-10 w-10 text-muted" aria-hidden="true" />
            }
            title="Nenhuma partida encontrada"
            description={
              all.length > 0
                ? "Nenhum jogo desta rodada combina com a busca e o filtro."
                : "Esta rodada não tem jogos."
            }
          />
        ) : (
          <div className="space-y-5">
            {groupByDay(visible).map((day) => (
              <section
                key={dayKey(day[0].kickoff)}
                className="overflow-hidden rounded-lg border border-line bg-surface-2"
              >
                <h2 className="flex items-center justify-between border-b border-line bg-surface px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-lime">
                  {formatDayHeading(day[0].kickoff)}
                  <span className="font-medium normal-case tracking-normal text-muted">
                    {day.length} {day.length === 1 ? "jogo" : "jogos"}
                  </span>
                </h2>
                <ul>
                  {day.map((match) => (
                    <MatchRow key={match.id} match={match} />
                  ))}
                </ul>
              </section>
            ))}
            <p className="text-center text-xs text-muted">
              Dica: clique em uma partida para ver escalações e estatísticas.
              Ctrl+← e Ctrl+→ trocam de rodada.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
