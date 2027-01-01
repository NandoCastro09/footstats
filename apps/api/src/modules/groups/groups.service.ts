import { randomInt, randomUUID } from "node:crypto";
import type { GroupDetail, GroupInvite, GroupSummary, Match, RankingEntry, RoundRanking, UserRecord } from "../../types.js";
import type { DataSource } from "../../sources/types.js";
import type { GroupsStore, GroupWithCount, MatchResult, PredictionsStore, ResultsStore } from "../../store/types.js";
import { resultKind, POINTS, type ScoreKind } from "../../lib/scoring.js";
import { forbidden, notFound, validationError } from "../../lib/errors.js";
import type { GroupInput, GroupRenameInput } from "./groups.schemas.js";

export type GroupsService = ReturnType<typeof createGroupsService>;

/** Limite de pessoas por bolão: grande para amigos, pequeno para não pesar o ranking. */
export const MAX_MEMBERS = 50;

// Sem 0/O, 1/I/L: o código pode ser lido em voz alta ou digitado sem confusão.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 8;

/** Um palpite num jogo encerrado do bolão, já com o tipo de acerto. */
export interface ScoredGuess {
  userId: string;
  round: number | null;
  kind: ScoreKind;
}

/** Classificação a partir dos palpites pontuados. Quem não pontuou aparece com zero. */
export function buildRanking(members: UserRecord[], guesses: ScoredGuess[], viewer: UserRecord): RankingEntry[] {
  const totals = new Map(members.map((m) => [m.id, { points: 0, exact: 0, outcome: 0, scored: 0 }]));
  for (const guess of guesses) {
    const total = totals.get(guess.userId);
    if (!total) continue;
    total.scored += 1;
    total.points += POINTS[guess.kind];
    if (guess.kind === "exact") total.exact += 1;
    if (guess.kind === "outcome") total.outcome += 1;
  }

  // Desempate: mais placares exatos; depois ordem alfabética, só para a lista ficar estável.
  const sorted = members
    .map((member) => ({ member, ...totals.get(member.id)! }))
    .sort((a, b) => b.points - a.points || b.exact - a.exact || a.member.name.localeCompare(b.member.name, "pt-BR"));

  let position = 0;
  return sorted.map((entry, index) => {
    const previous = sorted[index - 1];
    const tied = previous && previous.points === entry.points && previous.exact === entry.exact;
    if (!tied) position = index + 1;
    return {
      position,
      userId: entry.member.id,
      name: entry.member.name,
      pictureUrl: entry.member.pictureUrl,
      points: entry.points,
      exact: entry.exact,
      outcome: entry.outcome,
      scored: entry.scored,
      isMe: entry.member.id === viewer.id,
    };
  });
}

/** Um ranking por rodada que teve jogo palpitado encerrado, da mais recente para a mais antiga. */
export function buildRoundRankings(members: UserRecord[], guesses: ScoredGuess[], viewer: UserRecord): RoundRanking[] {
  const rounds = [...new Set(guesses.map((g) => g.round).filter((r): r is number => r !== null && r > 0))];
  return rounds
    .sort((a, b) => b - a)
    .map((round) => ({ round, ranking: buildRanking(members, guesses.filter((g) => g.round === round), viewer) }));
}

export function newInviteCode() {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function createGroupsService(
  source: DataSource,
  groups: GroupsStore,
  predictions: PredictionsStore,
  results: ResultsStore
) {
  const competitionCodes = () => new Set(source.listCompetitions().map((c) => c.code));

  const summary = (group: GroupWithCount, viewer: UserRecord): GroupSummary => ({
    id: group.id,
    name: group.name,
    inviteCode: group.inviteCode,
    competition: group.competition,
    memberCount: group.memberCount,
    isOwner: group.ownerId === viewer.id,
    createdAt: group.createdAt,
  });

  // Quem não é membro recebe 404, como se o bolão não existisse: não dá para descobrir bolões alheios pelo id.
  async function getAsMember(id: string, viewer: UserRecord) {
    const group = await groups.get(id);
    if (!group || !(await groups.isMember(id, viewer.id))) throw notFound("Bolão não encontrado.");
    return group;
  }

  /**
   * Placar final dos jogos palpitados. Primeiro olha o banco; o que faltar vem da fonte numa
   * chamada só (a temporada do campeonato do bolão), e os jogos que acabaram ficam guardados.
   */
  async function finishedResults(group: GroupWithCount, matchIds: string[]): Promise<Map<string, MatchResult>> {
    const saved = await results.getMany(matchIds);
    // Placar salvo antes do ranking por rodada não tem a rodada: busca de novo para completar.
    const missing = new Set(matchIds.filter((id) => saved.get(id)?.round == null));
    if (missing.size === 0) return saved;

    // Palpites de outros campeonatos não contam neste bolão, então basta a temporada dele.
    // Se a fonte falhar, o ranking sai com o que já está guardado em vez de dar erro.
    let season: Match[];
    try {
      season = await source.listMatches(group.competition);
    } catch {
      return saved;
    }
    const fresh: MatchResult[] = season
      .filter((m) => missing.has(m.id) && m.status === "finished" && m.homeScore !== null && m.awayScore !== null)
      .map((m) => ({
        matchId: m.id,
        competition: m.competition,
        homeScore: m.homeScore!,
        awayScore: m.awayScore!,
        round: m.round > 0 ? m.round : null,
      }));

    // Dados de reserva (mock) não são placares reais: esses não vão para o banco.
    if (fresh.length > 0 && !source.info().fallback) await results.save(fresh);
    for (const result of fresh) saved.set(result.matchId, result);
    return saved;
  }

  /** Ranking geral e por rodada, com uma leitura só dos palpites e dos placares. */
  async function rankings(group: GroupWithCount, viewer: UserRecord) {
    const members = await groups.members(group.id);
    const records = await predictions.listByUsers(members.map((m) => m.id));
    const finished = await finishedResults(group, [...new Set(records.map((r) => r.matchId))]);

    const guesses: ScoredGuess[] = [];
    for (const record of records) {
      const result = finished.get(record.matchId);
      // Só contam os jogos encerrados do campeonato do bolão.
      if (!result || result.competition !== group.competition || !record.userId) continue;
      guesses.push({ userId: record.userId, round: result.round, kind: resultKind(record, result) });
    }
    return {
      ranking: buildRanking(members, guesses, viewer),
      rounds: buildRoundRankings(members, guesses, viewer),
    };
  }

  return {
    async create(input: GroupInput, viewer: UserRecord): Promise<GroupDetail> {
      if (!competitionCodes().has(input.competition)) {
        throw validationError({ competition: "Campeonato não disponível." });
      }
      // Código repetido é muito improvável (31^8), mas confere mesmo assim.
      let inviteCode = newInviteCode();
      while (await groups.findByInviteCode(inviteCode)) inviteCode = newInviteCode();

      const id = randomUUID();
      await groups.create({
        id,
        name: input.name,
        inviteCode,
        ownerId: viewer.id,
        competition: input.competition,
        createdAt: new Date().toISOString(),
      });
      return this.get(id, viewer);
    },

    async listMine(viewer: UserRecord): Promise<GroupSummary[]> {
      return (await groups.listForUser(viewer.id)).map((g) => summary(g, viewer));
    },

    async get(id: string, viewer: UserRecord): Promise<GroupDetail> {
      const group = await getAsMember(id, viewer);
      return { ...summary(group, viewer), ...(await rankings(group, viewer)) };
    },

    /** O que aparece no link de convite. Funciona sem login, para mostrar o nome do bolão antes de entrar. */
    async invite(code: string, viewer: UserRecord | null): Promise<GroupInvite> {
      const group = await groups.findByInviteCode(code.toUpperCase());
      if (!group) throw notFound("Convite inválido. Peça um link novo para quem te convidou.");
      return {
        name: group.name,
        competition: group.competition,
        memberCount: group.memberCount,
        alreadyMember: viewer ? await groups.isMember(group.id, viewer.id) : false,
      };
    },

    async join(code: string, viewer: UserRecord): Promise<GroupDetail> {
      const group = await groups.findByInviteCode(code.toUpperCase());
      if (!group) throw notFound("Convite inválido. Peça um link novo para quem te convidou.");
      if (!(await groups.isMember(group.id, viewer.id))) {
        if (group.memberCount >= MAX_MEMBERS) {
          throw forbidden(`Este bolão já tem o máximo de ${MAX_MEMBERS} participantes.`);
        }
        await groups.addMember(group.id, viewer.id);
      }
      return this.get(group.id, viewer);
    },

    async leave(id: string, viewer: UserRecord) {
      const group = await getAsMember(id, viewer);
      if (group.ownerId === viewer.id) {
        throw forbidden("Você criou este bolão. Para sair, exclua o bolão.");
      }
      await groups.removeMember(id, viewer.id);
    },

    async rename(id: string, input: GroupRenameInput, viewer: UserRecord): Promise<GroupDetail> {
      const group = await getAsMember(id, viewer);
      if (group.ownerId !== viewer.id) throw forbidden("Só quem criou o bolão pode mudar o nome.");
      await groups.rename(id, input.name);
      return this.get(id, viewer);
    },

    async remove(id: string, viewer: UserRecord) {
      const group = await getAsMember(id, viewer);
      if (group.ownerId !== viewer.id) throw forbidden("Só quem criou o bolão pode excluí-lo.");
      await groups.remove(id);
    },
  };
}
