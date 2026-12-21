import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Lock } from "lucide-react";
import Button from "../Button";
import EmptyState from "../EmptyState";
import ErrorState from "../ErrorState";
import TeamCrest from "../TeamCrest";
import { PredictionListSkeleton } from "../skeletons/PageSkeletons";
import { useToast } from "../toast/toastContext";
import { cn } from "../../lib/cn";
import { formatKickoff } from "../../lib/format";
import { useCreatePrediction, useMatches, usePredictions, useUpdatePrediction } from "../../hooks/useApi";
import { ApiError } from "../../services/api";
import type { Match, Prediction } from "../../types";

// Quantos jogos aparecem de início; "Mostrar mais" abre o resto, de PAGE em PAGE.
const PAGE = 10;
// Últimos resultados com pontos.
const RECENT = 5;

/**
 * Aba "Jogos" do bolão: os próximos jogos da liga do bolão, com o placar direto na linha.
 * O palpite é da conta (vale para todos os bolões da mesma liga), por isso salvar aqui
 * também aparece em "Meus palpites".
 */
export default function GroupMatches({ competition }: { competition: string }) {
  const matchesQuery = useMatches({ competition, status: "scheduled" });
  const predictionsQuery = usePredictions();
  const [limit, setLimit] = useState(PAGE);
  const [openedAt] = useState(() => Date.now());

  const byMatch = useMemo(() => {
    const map = new Map<string, Prediction>();
    for (const prediction of predictionsQuery.data ?? []) map.set(prediction.matchId, prediction);
    return map;
  }, [predictionsQuery.data]);

  // Só jogos com horário no futuro, em ordem de data (a API recusa palpite em jogo começado).
  const upcoming = useMemo(
    () =>
      (matchesQuery.data ?? [])
        .filter((match) => Date.parse(match.kickoff) > openedAt)
        .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)),
    [matchesQuery.data, openedAt]
  );

  const recent = useMemo(
    () =>
      (predictionsQuery.data ?? [])
        .filter((p) => p.match.competition === competition && p.points !== null && p.points !== undefined)
        .sort((a, b) => Date.parse(b.match.kickoff) - Date.parse(a.match.kickoff))
        .slice(0, RECENT),
    [predictionsQuery.data, competition]
  );

  if (matchesQuery.isPending || predictionsQuery.isPending) return <PredictionListSkeleton />;
  if (matchesQuery.isError || predictionsQuery.isError) {
    const failed = matchesQuery.isError ? matchesQuery : predictionsQuery;
    return (
      <ErrorState
        error={failed.error}
        onRetry={() => {
          void matchesQuery.refetch();
          void predictionsQuery.refetch();
        }}
        retrying={matchesQuery.isFetching || predictionsQuery.isFetching}
      />
    );
  }

  const shown = upcoming.slice(0, limit);
  const pending = upcoming.filter((match) => !byMatch.has(match.id)).length;

  return (
    <div className="space-y-8">
      <section aria-labelledby="proximos-jogos" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="proximos-jogos" className="font-display text-xl font-bold uppercase text-ink">
            Próximos jogos
          </h3>
          {upcoming.length > 0 && (
            <p className="text-sm text-muted">
              {pending === 0
                ? "Você já palpitou em todos."
                : `${pending} ${pending === 1 ? "jogo" : "jogos"} sem palpite`}
            </p>
          )}
        </div>

        {upcoming.length === 0 ? (
          <EmptyState
            icon={<Lock className="h-10 w-10 text-lime" aria-hidden="true" />}
            title="Nenhum jogo aberto"
            description="Esta liga não tem jogos marcados agora. Quando a próxima rodada sair, os jogos aparecem aqui."
          />
        ) : (
          <>
            <ul className="divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
              {shown.map((match) => (
                // A key inclui o palpite: depois de salvar, a linha recomeça com o placar salvo.
                <MatchRow
                  key={`${match.id}-${byMatch.get(match.id)?.updatedAt ?? "novo"}`}
                  match={match}
                  prediction={byMatch.get(match.id)}
                />
              ))}
            </ul>
            {upcoming.length > shown.length && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => setLimit((value) => value + PAGE)}
                icon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
              >
                Mostrar mais jogos ({upcoming.length - shown.length})
              </Button>
            )}
          </>
        )}
        <p className="text-sm text-muted">
          O palpite vale para todos os seus bolões desta liga. Para comentar ou excluir, use{" "}
          <Link to="/palpites" className="font-semibold text-lime hover:underline">
            Meus palpites
          </Link>
          .
        </p>
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="ultimos-resultados" className="space-y-3">
          <h3 id="ultimos-resultados" className="font-display text-xl font-bold uppercase text-ink">
            Seus últimos resultados
          </h3>
          <ul className="divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
            {recent.map((prediction) => (
              <ResultRow key={prediction.id} prediction={prediction} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ScoreInput({
  value,
  onChange,
  label,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      max={20}
      step={1}
      placeholder="–"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 2))}
      className={cn(
        "h-11 w-12 rounded-[10px] border border-line-field bg-bg text-center font-display text-2xl font-bold tabular-nums text-ink",
        "placeholder:text-muted hover:border-lime focus:border-lime",
        "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      )}
    />
  );
}

function MatchRow({ match, prediction }: { match: Match; prediction?: Prediction }) {
  const toast = useToast();
  const createMutation = useCreatePrediction();
  const updateMutation = useUpdatePrediction();
  const [home, setHome] = useState(prediction ? String(prediction.homeGoals) : "");
  const [away, setAway] = useState(prediction ? String(prediction.awayGoals) : "");
  const [error, setError] = useState<string | null>(null);

  const saving = createMutation.isPending || updateMutation.isPending;
  const filled = home !== "" && away !== "";
  const homeGoals = Number(home);
  const awayGoals = Number(away);
  const valid = filled && homeGoals <= 20 && awayGoals <= 20;
  const unchanged = prediction !== undefined && prediction.homeGoals === homeGoals && prediction.awayGoals === awayGoals;

  async function save() {
    if (!valid || unchanged) return;
    setError(null);
    try {
      if (prediction) {
        await updateMutation.mutateAsync({
          id: prediction.id,
          input: { matchId: match.id, homeGoals, awayGoals, comment: prediction.comment },
        });
      } else {
        await createMutation.mutateAsync({ matchId: match.id, homeGoals, awayGoals, comment: "" });
      }
      toast.success("Palpite salvo", `${match.homeTeam.name} ${homeGoals} x ${awayGoals} ${match.awayTeam.name}`);
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : "Tente de novo.";
      setError(message);
      toast.error("Não foi possível salvar", message);
    }
  }

  const label = `${match.homeTeam.name} x ${match.awayTeam.name}`;
  return (
    <li className="px-4 py-3 sm:px-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        aria-label={`Palpite para ${label}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[15rem_minmax(0,1fr)_auto]"
      >
        <p className="col-start-1 row-start-1 truncate whitespace-nowrap text-xs font-semibold uppercase tracking-[0.08em] text-muted">
          Rodada {match.round} · {formatKickoff(match.kickoff)}
        </p>
        <div className="col-span-2 row-start-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)] items-center gap-2 md:col-span-1 md:col-start-2 md:row-start-1">
          <span className="flex min-w-0 items-center justify-end gap-2 text-right text-sm font-semibold text-ink">
            <span className="hidden truncate sm:inline">{match.homeTeam.shortName ?? match.homeTeam.name}</span>
            <TeamCrest team={match.homeTeam} size="sm" />
          </span>
          <ScoreInput value={home} onChange={setHome} label={`Gols do ${match.homeTeam.name}`} disabled={saving} />
          <span className="text-muted" aria-hidden="true">
            ×
          </span>
          <ScoreInput value={away} onChange={setAway} label={`Gols do ${match.awayTeam.name}`} disabled={saving} />
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
            <TeamCrest team={match.awayTeam} size="sm" />
            <span className="hidden truncate sm:inline">{match.awayTeam.shortName ?? match.awayTeam.name}</span>
          </span>
        </div>
        <div className="col-start-2 row-start-1 flex justify-end md:col-start-3">
          {unchanged ? (
            <span className="inline-flex h-9 items-center gap-1 text-sm font-semibold text-lime">
              <Check className="h-4 w-4" aria-hidden="true" />
              Salvo
            </span>
          ) : (
            <Button type="submit" size="sm" loading={saving} disabled={!valid}>
              {prediction ? "Atualizar" : "Salvar"}
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="col-span-full text-sm font-medium text-alert-text">
            {error}
          </p>
        )}
      </form>
    </li>
  );
}

const pointsStyle: Record<number, string> = {
  3: "bg-lime text-ink-inverse",
  1: "bg-lime/20 text-lime",
  0: "bg-surface-2 text-muted",
};

function ResultRow({ prediction }: { prediction: Prediction }) {
  const { match } = prediction;
  const points = prediction.points ?? 0;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
      <span className="min-w-0 text-ink">
        <span className="font-semibold">
          {match.homeTeam.name} {match.homeScore} x {match.awayScore} {match.awayTeam.name}
        </span>
        <span className="block text-muted">
          Seu palpite: {prediction.homeGoals} x {prediction.awayGoals}
        </span>
      </span>
      <span className={cn("rounded-full px-3 py-1 font-bold tabular-nums", pointsStyle[points] ?? pointsStyle[0])}>
        +{points} {points === 1 ? "pt" : "pts"}
      </span>
    </li>
  );
}
