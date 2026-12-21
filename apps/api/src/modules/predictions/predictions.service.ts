import { randomUUID } from "node:crypto";
import type { Match, Prediction, PredictionRecord, UserRecord } from "../../types.js";
import type { DataSource } from "../../sources/types.js";
import type { PredictionsStore } from "../../store/types.js";
import { predictionsSeed } from "../../data/predictions.js";
import { DEFAULT_COMPETITION } from "../../data/competitions.js";
import { maskEmail } from "../../lib/email.js";
import { scorePrediction } from "../../lib/scoring.js";
import { conflict, forbidden, notFound, validationError } from "../../lib/errors.js";
import type { PredictionInput, PredictionUpdateInput } from "./predictions.schemas.js";

export type PredictionsService = ReturnType<typeof createPredictionsService>;

interface Options {
  /** Coloca palpites de exemplo nos próximos jogos (só no modo memória, para demonstração). */
  seed: boolean;
}

/** Dados do palpite já com nome e e-mail resolvidos: da conta, ou digitados pelo visitante. */
type ResolvedInput = Omit<PredictionInput, "name" | "email"> & { name: string; email: string };

export function createPredictionsService(
  source: DataSource,
  store: PredictionsStore,
  { seed }: Options
) {
  let seeding: Promise<void> | null = null;

  function ensureSeeded() {
    if (!seed) return Promise.resolve();
    seeding ??= (async () => {
      const upcoming = (await source.listMatches(DEFAULT_COMPETITION))
        .filter((match) => match.status === "scheduled")
        .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
      for (const [index, item] of predictionsSeed.entries()) {
        const match = upcoming[index];
        if (match) await store.insert({ ...item, matchId: match.id });
      }
    })().catch((error) => {
      seeding = null;
      throw error;
    });
    return seeding;
  }

  function toPublic(
    { email, userId, ...record }: PredictionRecord,
    match: Match,
    viewer: UserRecord | null
  ): Prediction {
    return {
      ...record,
      emailMasked: maskEmail(email),
      match,
      fromAccount: userId !== null,
      mine: userId !== null && viewer?.id === userId,
      points: scorePrediction(record, match),
    };
  }

  async function withMatch(record: PredictionRecord, viewer: UserRecord | null) {
    const match = await source.findMatch(record.matchId);
    return match ? toPublic(record, match, viewer) : null;
  }

  // Com conta: nome e e-mail vêm da conta Google. Sem conta: do formulário.
  function resolve(
    input: PredictionUpdateInput,
    viewer: UserRecord | null,
    current?: PredictionRecord
  ): ResolvedInput {
    if (viewer) return { ...input, name: viewer.name, email: viewer.email };
    const name = input.name ?? current?.name;
    const email = input.email ?? current?.email;
    if (!name || !email) {
      throw validationError({
        ...(!name && { name: "Informe seu nome." }),
        ...(!email && { email: "Informe seu e-mail." }),
      });
    }
    return { ...input, name, email };
  }

  // Palpite feito com conta só pode ser alterado pela mesma conta.
  // Palpites antigos, sem conta, continuam como antes.
  function assertOwner(record: PredictionRecord, viewer: UserRecord | null) {
    if (record.userId !== null && record.userId !== viewer?.id) {
      throw forbidden("Só quem fez este palpite pode alterá-lo. Entre com a mesma conta Google.");
    }
  }

  async function assertValid(input: ResolvedInput, userId: string | null, ignoreId?: string) {
    const match = await source.findMatch(input.matchId);
    if (!match) {
      throw validationError({ matchId: "Partida não encontrada." });
    }
    // O horário também conta: a fonte real às vezes demora para marcar um jogo como iniciado.
    if (match.status !== "scheduled" || Date.parse(match.kickoff) <= Date.now()) {
      throw validationError({
        matchId: "Só é possível palpitar em partidas que ainda não começaram.",
      });
    }

    const duplicate = await store.hasDuplicate({
      matchId: input.matchId,
      email: input.email,
      userId,
      ignoreId,
    });
    if (duplicate) {
      throw conflict("Você já tem um palpite para essa partida.", {
        matchId: "Você já palpitou nesta partida. Edite o palpite existente.",
      });
    }
    return match;
  }

  return {
    async list(matchId?: string, viewer: UserRecord | null = null): Promise<Prediction[]> {
      await ensureSeeded();
      const records = await store.list(matchId);
      const predictions = await Promise.all(records.map((record) => withMatch(record, viewer)));
      return predictions.filter((p): p is Prediction => p !== null);
    },

    async create(input: PredictionUpdateInput, viewer: UserRecord | null = null): Promise<Prediction> {
      await ensureSeeded();
      const resolved = resolve(input, viewer);
      const userId = viewer?.id ?? null;
      const match = await assertValid(resolved, userId);
      const now = new Date().toISOString();
      const record: PredictionRecord = {
        id: randomUUID(),
        userId,
        ...resolved,
        comment: resolved.comment ?? "",
        createdAt: now,
        updatedAt: now,
      };
      await store.insert(record);
      return toPublic(record, match, viewer);
    },

    async update(id: string, input: PredictionUpdateInput, viewer: UserRecord | null = null): Promise<Prediction> {
      await ensureSeeded();
      const current = await store.get(id);
      if (!current) throw notFound(`Palpite "${id}" não encontrado.`);
      assertOwner(current, viewer);
      // Palpite antigo, sem conta, editado por alguém logado: continua com o nome e e-mail que tinha.
      const resolved = current.userId === null ? resolve(input, null, current) : resolve(input, viewer, current);
      const match = await assertValid(resolved, current.userId, id);
      const record: PredictionRecord = {
        ...current,
        ...resolved,
        comment: resolved.comment ?? "",
        updatedAt: new Date().toISOString(),
      };
      await store.update(record);
      return toPublic(record, match, viewer);
    },

    /** Confere se o palpite existe e se quem pede pode alterá-lo, antes de validar o corpo. */
    async assertCanChange(id: string, viewer: UserRecord | null = null) {
      await ensureSeeded();
      const current = await store.get(id);
      if (!current) throw notFound(`Palpite "${id}" não encontrado.`);
      assertOwner(current, viewer);
    },

    async remove(id: string, viewer: UserRecord | null = null) {
      await ensureSeeded();
      const current = await store.get(id);
      if (!current) throw notFound(`Palpite "${id}" não encontrado.`);
      assertOwner(current, viewer);
      await store.remove(id);
    },

    async reset() {
      await store.clear();
      seeding = null;
    },
  };
}
