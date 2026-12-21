import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, LogIn, Users } from "lucide-react";
import Button from "../components/Button";
import ErrorState from "../components/ErrorState";
import PageHero from "../components/PageHero";
import { HeroSkeleton } from "../components/skeletons/PageSkeletons";
import GroupSignIn from "../components/groups/GroupSignIn";
import { useToast } from "../components/toast/toastContext";
import { useAuth } from "../auth/authContext";
import { useGroupInvite, useJoinGroup } from "../hooks/useApi";
import { usePageTitle } from "../hooks/usePageTitle";
import { useLeague } from "../league/leagueContext";
import { ApiError } from "../services/api";

// O link que os amigos recebem: mostra o bolão antes do login e entra com um clique.
export default function InvitePage() {
  usePageTitle("Convite para bolão");
  const { code = "" } = useParams();
  const { status } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { competitions } = useLeague();
  const inviteQuery = useGroupInvite(code.toUpperCase());
  const joinMutation = useJoinGroup();

  if (inviteQuery.isPending) return <HeroSkeleton />;
  if (inviteQuery.isError) {
    return (
      <div className="space-y-6 pt-8">
        <ErrorState
          error={inviteQuery.error}
          title="Convite não encontrado"
          onRetry={inviteQuery.error instanceof ApiError && inviteQuery.error.status === 404 ? undefined : () => inviteQuery.refetch()}
        />
        <Link to="/boloes" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-2 hover:text-lime">
          Ir para seus bolões
        </Link>
      </div>
    );
  }

  const invite = inviteQuery.data;
  const competition = competitions.find((c) => c.code === invite.competition);

  function join() {
    joinMutation.mutate(code, {
      onSuccess: (group) => {
        toast.success("Você entrou no bolão!", group.name);
        navigate(`/boloes/${group.id}`);
      },
      onError: (error) =>
        toast.error("Não foi possível entrar", error instanceof ApiError ? error.message : "Tente de novo."),
    });
  }

  return (
    <div className="space-y-10">
      <PageHero
        eyebrow={`Convite · ${competition?.name ?? invite.competition}`}
        title={invite.name}
        description={`Você foi convidado para este bolão. ${invite.memberCount} ${
          invite.memberCount === 1 ? "pessoa já participa" : "pessoas já participam"
        }. Placar exato vale 3 pontos; acertar só o vencedor ou o empate vale 1.`}
      >
        {status === "signed-in" && (
          <div className="mt-6 flex flex-wrap gap-3">
            {invite.alreadyMember ? (
              <Button
                onClick={() => joinMutation.mutate(code, { onSuccess: (group) => navigate(`/boloes/${group.id}`) })}
                loading={joinMutation.isPending}
                icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Você já participa · abrir bolão
              </Button>
            ) : (
              <Button
                onClick={join}
                loading={joinMutation.isPending}
                icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
              >
                Entrar no bolão
              </Button>
            )}
          </div>
        )}
      </PageHero>

      {status !== "signed-in" && (
        <GroupSignIn message="Entre com o Google para participar. Depois de entrar, é só clicar em Entrar no bolão." />
      )}
      {status === "signed-in" && !invite.alreadyMember && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Users className="h-4 w-4" aria-hidden="true" />
          Seu nome e sua foto do Google aparecem no ranking para os outros participantes.
        </p>
      )}
    </div>
  );
}
