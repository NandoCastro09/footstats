import { useSearchParams } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";
import EmptyState from "@web/components/EmptyState";
import ErrorState from "@web/components/ErrorState";
import LeagueTable from "@web/components/LeagueTable";
import ScorersTable from "@web/components/ScorersTable";
import { TableSkeleton } from "@web/components/skeletons/PageSkeletons";
import { useScorers, useStandings } from "@web/hooks/useApi";
import { usePageTitle } from "@web/hooks/usePageTitle";
import { useLeague } from "@web/league/leagueContext";
import PageHeader, { ToolButton } from "../components/PageHeader";

type Tab = "tabela" | "artilharia";

function Standings() {
  const { code, competition } = useLeague();
  const { data, isPending, isError, error, refetch, isFetching } =
    useStandings(code);
  if (isPending) return <TableSkeleton rows={12} />;
  if (isError)
    return (
      <ErrorState
        error={error}
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  if (data.length === 0)
    return (
      <EmptyState
        title="Tabela indisponível"
        description="A liga ainda não tem classificação."
      />
    );
  return (
    <LeagueTable
      standings={data}
      competition={code}
      caption={`Classificação: ${competition?.name ?? code}`}
    />
  );
}

function Scorers() {
  const { code, competition } = useLeague();
  const { data, isPending, isError, error, refetch, isFetching } = useScorers({
    competition: code,
    limit: 100,
  });
  if (isPending) return <TableSkeleton rows={12} form={false} />;
  if (isError)
    return (
      <ErrorState
        error={error}
        onRetry={() => refetch()}
        retrying={isFetching}
        title="Não foi possível carregar a artilharia"
      />
    );
  if (data.length === 0)
    return (
      <EmptyState
        title="Artilharia indisponível"
        description="Nenhum gol registrado ainda."
      />
    );
  return (
    <ScorersTable
      scorers={data}
      caption={`Artilharia: ${competition?.name ?? code}`}
    />
  );
}

/** Classificação e artilharia em abas, reaproveitando as tabelas do site. */
export default function StandingsView() {
  usePageTitle("Classificação");
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("aba") === "artilharia" ? "artilharia" : "tabela";
  const { code, competition } = useLeague();
  const standings = useStandings(code);
  const scorers = useScorers(
    { competition: code, limit: 100 },
    tab === "artilharia"
  );
  const active = tab === "tabela" ? standings : scorers;

  return (
    <>
      <PageHeader
        title="Classificação"
        subtitle={
          competition
            ? `${competition.name} ${competition.season} · clique no cabeçalho de uma coluna para ordenar`
            : "Carregando liga…"
        }
        actions={
          <ToolButton
            onClick={() => active.refetch()}
            disabled={active.isFetching}
          >
            {active.isFetching ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            Atualizar
          </ToolButton>
        }
        toolbar={
          <div
            role="tablist"
            aria-label="Visualização"
            className="flex items-center gap-1"
          >
            {(["tabela", "artilharia"] as const).map((value) => (
              <ToolButton
                key={value}
                role="tab"
                aria-selected={tab === value}
                active={tab === value}
                onClick={() =>
                  setParams(value === "tabela" ? {} : { aba: value }, {
                    replace: true,
                  })
                }
              >
                {value === "tabela" ? "Tabela" : "Artilharia"}
              </ToolButton>
            ))}
          </div>
        }
      />
      <div className="px-6 py-5">
        {tab === "tabela" ? <Standings /> : <Scorers />}
      </div>
    </>
  );
}
