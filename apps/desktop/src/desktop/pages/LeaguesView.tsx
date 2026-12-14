import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Search } from "lucide-react";
import EmptyState from "@web/components/EmptyState";
import ErrorState from "@web/components/ErrorState";
import { LeagueGroupsSkeleton } from "@web/components/skeletons/PageSkeletons";
import { useCompetitions } from "@web/hooks/useApi";
import { usePageTitle } from "@web/hooks/usePageTitle";
import { useLeague } from "@web/league/leagueContext";
import { cn } from "@web/lib/cn";
import PageHeader from "../components/PageHeader";

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Escolha da liga: um clique troca a liga do app inteiro e volta para as partidas. */
export default function LeaguesView() {
  usePageTitle("Ligas");
  const navigate = useNavigate();
  const { code, setLeague } = useLeague();
  const { data, isPending, isError, error, refetch, isFetching } =
    useCompetitions();
  const [search, setSearch] = useState("");

  const list = useMemo(() => {
    const term = normalize(search.trim());
    return (data ?? []).filter(
      (c) => !term || normalize(`${c.name} ${c.country}`).includes(term)
    );
  }, [data, search]);

  return (
    <>
      <PageHeader
        title="Ligas"
        subtitle="Escolha o campeonato que o app vai mostrar"
        toolbar={
          <div className="relative w-72">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar liga"
              placeholder="Buscar liga ou país"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 w-full rounded-md border border-line-strong bg-surface pl-8 pr-2 text-sm text-ink placeholder:text-muted focus:border-lime focus:outline-none"
            />
          </div>
        }
      />
      <div className="px-6 py-5">
        {isPending ? (
          <LeagueGroupsSkeleton />
        ) : isError ? (
          <ErrorState
            error={error}
            onRetry={() => refetch()}
            retrying={isFetching}
          />
        ) : list.length === 0 ? (
          <EmptyState
            title="Nenhuma liga encontrada"
            description="Tente outro nome ou país."
          />
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3">
            {list.map((competition) => {
              const current = competition.code === code;
              return (
                <li key={competition.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setLeague(competition.code);
                      navigate("/");
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border bg-surface p-3 text-left transition-colors hover:border-lime",
                      current ? "border-lime" : "border-line"
                    )}
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-[#F4F6F1] p-1.5">
                      <img
                        src={competition.emblem}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">
                        {competition.name}
                      </span>
                      <span className="block text-sm text-muted">
                        {competition.country} · {competition.season}
                      </span>
                    </span>
                    {current && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold uppercase text-ink-inverse">
                        <Check className="h-3 w-3" aria-hidden="true" /> Atual
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
