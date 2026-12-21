import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, LogIn, Plus, Users } from "lucide-react";
import Button from "../components/Button";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import Input from "../components/Input";
import PageHero, { SectionTitle } from "../components/PageHero";
import Select from "../components/Select";
import { PredictionListSkeleton } from "../components/skeletons/PageSkeletons";
import GroupSignIn from "../components/groups/GroupSignIn";
import { useToast } from "../components/toast/toastContext";
import { useAuth } from "../auth/authContext";
import { useCreateGroup, useGroups } from "../hooks/useApi";
import { usePageTitle } from "../hooks/usePageTitle";
import { useLeague } from "../league/leagueContext";
import { ApiError } from "../services/api";

/** Aceita o código ou o link inteiro do convite colado. */
function inviteCodeFrom(text: string) {
  const trimmed = text.trim();
  const fromLink = trimmed.match(/convite\/([A-Za-z0-9]+)/);
  return (fromLink ? fromLink[1] : trimmed).toUpperCase();
}

export default function GroupsPage() {
  usePageTitle("Bolões");
  const { status } = useAuth();
  const signedIn = status === "signed-in";
  const groupsQuery = useGroups(signedIn);
  const { code: league, competitions } = useLeague();
  const competitionName = (code: string) => competitions.find((c) => c.code === code)?.name ?? code;

  return (
    <div className="space-y-10">
      <PageHero
        eyebrow="Bolões · com os amigos"
        title={
          <>
            Seu <span className="text-lime">bolão</span>
          </>
        }
        description="Crie um bolão, mande o link para os amigos e acompanhem o ranking. Placar exato vale 3 pontos; acertar só o vencedor ou o empate vale 1."
      />

      {!signedIn ? (
        <GroupSignIn message="Bolões são por conta: entre com o Google para criar um bolão ou aceitar um convite." />
      ) : (
        <div className="flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-[999_1_480px] space-y-6">
            <CreateGroupForm defaultCompetition={league} />
            <JoinGroupForm />
          </div>

          <section aria-labelledby="meus-boloes" className="min-w-0 flex-[1_1_320px] space-y-4">
            <SectionTitle id="meus-boloes" size="md">
              Seus bolões
              {groupsQuery.isSuccess && (
                <span className="ml-2 font-sans text-base font-medium normal-case text-muted">
                  · {groupsQuery.data.length}
                </span>
              )}
            </SectionTitle>

            {groupsQuery.isPending ? (
              <PredictionListSkeleton count={2} />
            ) : groupsQuery.isError ? (
              <ErrorState
                error={groupsQuery.error}
                onRetry={() => groupsQuery.refetch()}
                retrying={groupsQuery.isFetching}
              />
            ) : groupsQuery.data.length === 0 ? (
              <EmptyState
                icon={<Users className="h-10 w-10 text-lime" aria-hidden="true" />}
                title="Nenhum bolão ainda"
                description="Crie o primeiro ou entre com o código que um amigo te mandou."
              />
            ) : (
              <ul className="space-y-3">
                {groupsQuery.data.map((group) => (
                  <li key={group.id}>
                    <Link
                      to={`/boloes/${group.id}`}
                      className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-lime/60 focus-visible:outline-2 focus-visible:outline-lime"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-lg font-bold text-ink">{group.name}</span>
                        <span className="block text-sm text-muted">
                          {competitionName(group.competition)} · {group.memberCount}{" "}
                          {group.memberCount === 1 ? "participante" : "participantes"}
                          {group.isOwner && " · você criou"}
                        </span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function CreateGroupForm({ defaultCompetition }: { defaultCompetition: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  const createMutation = useCreateGroup();
  const { competitions } = useLeague();
  const [name, setName] = useState("");
  const [competition, setCompetition] = useState(defaultCompetition);
  const [error, setError] = useState<string | undefined>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 3) return setError("O nome precisa ter pelo menos 3 caracteres.");
    setError(undefined);
    try {
      const group = await createMutation.mutateAsync({ name: trimmed, competition });
      toast.success("Bolão criado!", "Agora é só mandar o link de convite para os amigos.");
      navigate(`/boloes/${group.id}`);
    } catch (err) {
      const message =
        err instanceof ApiError ? (err.details?.name ?? err.details?.competition ?? err.message) : "Tente de novo.";
      setError(message);
    }
  }

  return (
    <section aria-labelledby="criar-bolao" className="rounded-panel border border-line bg-surface p-5 sm:p-7">
      <h2 id="criar-bolao" className="mb-4 font-display text-3xl font-extrabold uppercase text-ink">
        Criar bolão
      </h2>
      <form onSubmit={submit} noValidate className="grid gap-x-4 sm:grid-cols-[1fr_auto]">
        <Input
          label="Nome do bolão"
          required
          maxLength={40}
          placeholder="Ex.: Bolão da firma"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={error}
        />
        <Select label="Campeonato" value={competition} onChange={(event) => setCompetition(event.target.value)}>
          {competitions.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button
          type="submit"
          className="sm:col-span-2 sm:justify-self-start"
          loading={createMutation.isPending}
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
        >
          Criar bolão
        </Button>
      </form>
    </section>
  );
}

function JoinGroupForm() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = inviteCodeFrom(code);
    if (!/^[A-Z0-9]{6,12}$/.test(parsed)) return setError("Cole o código de 8 letras e números, ou o link do convite.");
    setError(undefined);
    navigate(`/convite/${parsed}`);
  }

  return (
    <section aria-labelledby="entrar-bolao" className="rounded-panel border border-line bg-surface p-5 sm:p-7">
      <h2 id="entrar-bolao" className="mb-4 font-display text-3xl font-extrabold uppercase text-ink">
        Entrar com código
      </h2>
      <form onSubmit={submit} noValidate className="grid gap-x-4 sm:grid-cols-[1fr_auto] sm:items-start">
        <Input
          label="Código ou link do convite"
          required
          placeholder="Ex.: K7M2QX9P"
          autoCapitalize="characters"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={error}
        />
        <Button
          type="submit"
          variant="secondary"
          className="sm:mt-7"
          icon={<LogIn className="h-4 w-4" aria-hidden="true" />}
        >
          Ver convite
        </Button>
      </form>
    </section>
  );
}
