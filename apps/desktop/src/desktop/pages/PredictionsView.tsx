import { useMemo, useState } from "react";
import { MessageSquarePlus, Plus, Search } from "lucide-react";
import EmptyState from "@web/components/EmptyState";
import ErrorState from "@web/components/ErrorState";
import { PredictionListSkeleton } from "@web/components/skeletons/PageSkeletons";
import PredictionCard from "@web/components/predictions/PredictionCard";
import PredictionForm from "@web/components/predictions/PredictionForm";
import { useToast } from "@web/components/toast/toastContext";
import { useDeletePrediction, usePredictions } from "@web/hooks/useApi";
import { usePageTitle } from "@web/hooks/usePageTitle";
import { useLeague } from "@web/league/leagueContext";
import { ApiError } from "@web/services/api";
import type { Prediction } from "@web/types";
import PageHeader, { ToolButton } from "../components/PageHeader";

function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Palpites em dois painéis: lista à esquerda, formulário à direita (o mesmo do site,
 * com a mesma validação). A exclusão pede confirmação numa caixa de diálogo nativa.
 */
export default function PredictionsView() {
  usePageTitle("Palpites");
  const toast = useToast();
  const { code: league, competition } = useLeague();
  const predictionsQuery = usePredictions();
  const deleteMutation = useDeletePrediction();
  const [editing, setEditing] = useState<Prediction | null>(null);
  const [search, setSearch] = useState("");

  const predictions = useMemo(
    () => predictionsQuery.data ?? [],
    [predictionsQuery.data]
  );
  const filtered = useMemo(() => {
    const term = normalize(search.trim());
    if (!term) return predictions;
    return predictions.filter((p) =>
      [p.name, p.match.homeTeam.name, p.match.awayTeam.name, p.comment].some(
        (text) => normalize(text).includes(term)
      )
    );
  }, [predictions, search]);

  async function remove(prediction: Prediction) {
    const { match } = prediction;
    const confirmed = window.footstats
      ? await window.footstats.confirm({
          title: "Excluir palpite",
          message: `Excluir o palpite de ${prediction.name}?`,
          detail: `${match.homeTeam.name} ${prediction.homeGoals} x ${prediction.awayGoals} ${match.awayTeam.name}\n\nEssa ação não pode ser desfeita.`,
          confirmLabel: "Excluir",
        })
      : window.confirm(`Excluir o palpite de ${prediction.name}?`);
    if (!confirmed) return;

    deleteMutation.mutate(prediction.id, {
      onSuccess: () => {
        toast.success(
          "Palpite excluído",
          `O palpite de ${prediction.name} foi removido.`
        );
        if (editing?.id === prediction.id) setEditing(null);
      },
      onError: (error) =>
        toast.error(
          "Não foi possível excluir",
          error instanceof ApiError ? error.message : "Tente novamente."
        ),
    });
  }

  return (
    <>
      <PageHeader
        title="Palpites"
        subtitle={`Crave o placar das partidas que ainda não começaram · ${competition?.name ?? "carregando liga"}`}
        actions={
          <ToolButton
            onClick={() => setEditing(null)}
            active={!editing}
            title="Novo palpite (Ctrl+N)"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Novo palpite
          </ToolButton>
        }
      />

      <div className="grid grid-cols-[minmax(320px,400px)_minmax(0,1fr)] items-start gap-6 px-6 py-5">
        <section
          aria-labelledby="lista-palpites"
          className="flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h2
              id="lista-palpites"
              className="text-xs font-bold uppercase tracking-[0.12em] text-muted"
            >
              Palpites enviados{" "}
              {predictionsQuery.isSuccess && `· ${predictions.length}`}
            </h2>
          </div>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar palpite"
              placeholder="Buscar por nome ou time"
              value={search}
              maxLength={50}
              onChange={(event) => setSearch(event.target.value)}
              className="h-8 w-full rounded-md border border-line-strong bg-surface pl-8 pr-2 text-sm text-ink placeholder:text-muted focus:border-lime focus:outline-none"
            />
          </div>

          {predictionsQuery.isPending ? (
            <PredictionListSkeleton />
          ) : predictionsQuery.isError ? (
            <ErrorState
              error={predictionsQuery.error}
              onRetry={() => predictionsQuery.refetch()}
              retrying={predictionsQuery.isFetching}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={
                <MessageSquarePlus
                  className="h-10 w-10 text-lime"
                  aria-hidden="true"
                />
              }
              title={
                predictions.length === 0
                  ? "Nenhum palpite ainda"
                  : "Nada encontrado"
              }
              description={
                predictions.length === 0
                  ? "Use o formulário ao lado para enviar o primeiro."
                  : "Nenhum palpite combina com a busca."
              }
            />
          ) : (
            <ul className="space-y-3">
              {filtered.map((prediction) => (
                <li key={prediction.id}>
                  <PredictionCard
                    prediction={prediction}
                    isEditing={editing?.id === prediction.id}
                    onEdit={setEditing}
                    onDelete={remove}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="form-palpite"
          className="sticky top-[110px] rounded-lg border border-line bg-surface p-6"
        >
          <h2
            id="form-palpite"
            className="mb-3 font-display text-2xl font-bold uppercase text-ink"
          >
            {editing ? "Editar palpite" : "Novo palpite"}
          </h2>
          <PredictionForm
            key={editing?.id ?? `novo-${league}`}
            editing={editing}
            onDone={() => setEditing(null)}
          />
        </section>
      </div>
    </>
  );
}
