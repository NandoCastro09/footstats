import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, LogOut, Pencil, Share2, Trash2 } from "lucide-react";
import Button from "../components/Button";
import ErrorState from "../components/ErrorState";
import Modal from "../components/Modal";
import Select from "../components/Select";
import PageHero from "../components/PageHero";
import { TableSkeleton } from "../components/skeletons/PageSkeletons";
import GroupSignIn from "../components/groups/GroupSignIn";
import GroupMatches from "../components/groups/GroupMatches";
import RankingTable from "../components/groups/RankingTable";
import RenameGroupModal from "../components/groups/RenameGroupModal";
import MatchTabs, { type TabItem } from "../components/match/MatchTabs";
import { panelId, tabId } from "../components/match/tabIds";
import { useToast } from "../components/toast/toastContext";
import { useAuth } from "../auth/authContext";
import { useDeleteGroup, useGroup, useLeaveGroup } from "../hooks/useApi";
import { usePageTitle } from "../hooks/usePageTitle";
import { useLeague } from "../league/leagueContext";
import { ApiError } from "../services/api";
import type { GroupDetail } from "../types";

type GroupTab = "jogos" | "ranking";
const groupTabs: TabItem<GroupTab>[] = [
  { id: "jogos", label: "Jogos" },
  { id: "ranking", label: "Ranking" },
];

export default function GroupPage() {
  const { id = "" } = useParams();
  const { status } = useAuth();
  const signedIn = status === "signed-in";
  const groupQuery = useGroup(id, signedIn);
  usePageTitle(groupQuery.data?.name ?? "Bolão");

  if (!signedIn) {
    return (
      <div className="space-y-10 pt-8">
        <GroupSignIn message="Entre com o Google para ver o ranking deste bolão." />
      </div>
    );
  }
  if (groupQuery.isPending) return <TableSkeleton rows={5} form={false} />;
  if (groupQuery.isError) {
    return (
      <div className="space-y-6 pt-8">
        <BackLink />
        <ErrorState
          error={groupQuery.error}
          title="Não foi possível abrir o bolão"
          onRetry={() => groupQuery.refetch()}
          retrying={groupQuery.isFetching}
        />
      </div>
    );
  }
  return <GroupView group={groupQuery.data} />;
}

function BackLink() {
  return (
    <Link to="/boloes" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2 hover:text-lime">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Seus bolões
    </Link>
  );
}

function GroupView({ group }: { group: GroupDetail }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { competitions } = useLeague();
  const leaveMutation = useLeaveGroup();
  const deleteMutation = useDeleteGroup();
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<GroupTab>("jogos");
  const [renaming, setRenaming] = useState(false);
  // "geral" ou o número da rodada, como texto (valor do <select>).
  const [rankingView, setRankingView] = useState("geral");

  const competition = competitions.find((c) => c.code === group.competition);
  const inviteLink = `${window.location.origin}/convite/${group.inviteCode}`;
  const inviteText = `Entra no meu bolão "${group.name}" no FootStats: ${inviteLink}`;
  const canShare = typeof navigator.share === "function";
  const me = group.ranking.find((entry) => entry.isMe);
  // API antiga não manda as rodadas: aí só existe o ranking geral.
  const rounds = group.rounds ?? [];
  const selectedRound = rounds.find((r) => String(r.round) === rankingView);
  const shownRanking = selectedRound?.ranking ?? group.ranking;

  // No celular abre o menu de compartilhar do sistema; no computador, o WhatsApp Web.
  async function shareInvite() {
    if (canShare) {
      try {
        await navigator.share({ title: group.name, text: inviteText });
      } catch {
        // Fechar o menu sem escolher também cai aqui: não é erro.
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(inviteText)}`, "_blank", "noopener,noreferrer");
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast.success("Link copiado", "Mande para os amigos no WhatsApp.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar", "Selecione o link e copie manualmente.");
    }
  }

  // O dono exclui o bolão; os outros só saem dele.
  const mutation = group.isOwner ? deleteMutation : leaveMutation;
  function confirm() {
    mutation.mutate(group.id, {
      onSuccess: () => {
        toast.success(group.isOwner ? "Bolão excluído" : "Você saiu do bolão", group.name);
        navigate("/boloes");
      },
      onError: (error) => {
        toast.error("Não foi possível concluir", error instanceof ApiError ? error.message : "Tente de novo.");
        setConfirming(false);
      },
    });
  }

  const invite = (
    <section aria-labelledby="convite" className="rounded-panel border border-line bg-surface p-5 sm:p-7">
      <h2 id="convite" className="font-display text-2xl font-extrabold uppercase text-ink">
        Convidar amigos
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        Quem abrir o link entra com a conta Google e já aparece no ranking. Código:{" "}
        <span className="font-mono font-semibold tracking-widest text-ink">{group.inviteCode}</span>
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-[1_1_16rem] truncate rounded-[10px] border border-line bg-bg px-3 py-2.5 text-sm text-ink-2">
          {inviteLink}
        </code>
        <Button onClick={shareInvite} icon={<Share2 className="h-4 w-4" aria-hidden="true" />}>
          {canShare ? "Compartilhar" : "Mandar no WhatsApp"}
        </Button>
        <Button
          variant="secondary"
          onClick={copyInvite}
          icon={
            copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />
          }
        >
          {copied ? "Copiado" : "Copiar link"}
        </Button>
      </div>
    </section>
  );

  return (
    <div className="space-y-10">
      <div className="pt-4">
        <BackLink />
      </div>
      <PageHero
        className="!pt-0"
        eyebrow={`Bolão · ${competition ? `${competition.name} ${competition.season}` : group.competition}`}
        title={group.name}
        description={
          me
            ? `Você está em ${me.position}º lugar, com ${me.points} ${me.points === 1 ? "ponto" : "pontos"}. Placar exato vale 3; acertar só o vencedor ou o empate vale 1.`
            : "Placar exato vale 3 pontos; acertar só o vencedor ou o empate vale 1."
        }
      />

      {/* Bolão novo, só com o dono: o convite vem primeiro. */}
      {group.memberCount === 1 && invite}

      <section aria-label="Jogos e ranking do bolão" className="space-y-5">
        <div className="max-w-sm">
          <MatchTabs tabs={groupTabs} active={tab} onChange={setTab} idPrefix="bolao" label="Seções do bolão" />
        </div>
        <div role="tabpanel" id={panelId("bolao", tab)} aria-labelledby={tabId("bolao", tab)}>
          {tab === "jogos" ? (
            <GroupMatches competition={group.competition} />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-x-4">
                <p className="pb-5 text-sm text-ink-2">
                  {group.memberCount} {group.memberCount === 1 ? "participante" : "participantes"}
                </p>
                {rounds.length > 0 && (
                  <Select
                    label="Ver ranking"
                    className="w-48"
                    value={selectedRound ? rankingView : "geral"}
                    onChange={(event) => setRankingView(event.target.value)}
                  >
                    <option value="geral">Geral</option>
                    {rounds.map((r) => (
                      <option key={r.round} value={String(r.round)}>
                        Rodada {r.round}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              <RankingTable ranking={shownRanking} />
              <p className="text-sm text-muted">
                {selectedRound
                  ? `Só os jogos da rodada ${selectedRound.round} já encerrados.`
                  : `Contam os palpites nos jogos do ${competition?.name ?? "campeonato"} já encerrados.`}{" "}
                Empate em pontos é desfeito pelo número de placares exatos.
              </p>
            </div>
          )}
        </div>
      </section>

      {group.memberCount > 1 && invite}

      <div className="flex flex-wrap gap-3 border-t border-line pt-6">
        {group.isOwner && (
          <Button
            variant="ghost"
            onClick={() => setRenaming(true)}
            icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
          >
            Renomear bolão
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => setConfirming(true)}
          icon={
            group.isOwner ? (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )
          }
        >
          {group.isOwner ? "Excluir bolão" : "Sair do bolão"}
        </Button>
      </div>

      {group.isOwner && (
        <RenameGroupModal
          isOpen={renaming}
          groupId={group.id}
          currentName={group.name}
          onClose={() => setRenaming(false)}
        />
      )}

      <Modal
        isOpen={confirming}
        title={group.isOwner ? "Excluir bolão" : "Sair do bolão"}
        onClose={() => !mutation.isPending && setConfirming(false)}
        onConfirm={confirm}
        confirmText={group.isOwner ? "Excluir" : "Sair"}
        confirmVariant="danger"
        confirmLoading={mutation.isPending}
      >
        <p>
          {group.isOwner ? (
            <>
              Excluir <strong>{group.name}</strong> tira o bolão de todos os {group.memberCount} participantes. Os
              palpites de cada um continuam salvos. Essa ação não pode ser desfeita.
            </>
          ) : (
            <>
              Você sai de <strong>{group.name}</strong> e deixa de aparecer no ranking. Para voltar, vai precisar do
              link de convite de novo.
            </>
          )}
        </p>
      </Modal>
    </div>
  );
}
