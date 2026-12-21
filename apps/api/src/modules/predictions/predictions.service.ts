import { randomUUID } from "node:crypto";
import type { Match, Prediction, PredictionRecord, UserRecord } from "../../types.js";
import type { DataSource } from "../../sources/types.js";
import type { PredictionsStore } from "../../store/types.js";
import { maskEmail } from "../../lib/email.js";
import { scorePrediction } from "../../lib/scoring.js";
import { conflict, forbidden, notFound, validationError } from "../../lib/errors.js";
import type { PredictionInput } from "./predictions.schemas.js";

export type PredictionsService = ReturnType<typeof createPredictionsService>;

// Palpites são sempre de uma conta: cada pessoa vê, cria e altera só os seus.
// Palpites antigos, feitos sem conta, continuam no banco, mas não aparecem nem podem ser alterados.
export function createPredictionsService(source: DataSource, store: PredictionsStore) {
  function toPublic({ email, userId, ...record }: PredictionRecord, match: Match, viewer: UserRecord): Prediction {
    return {
      ...record,
      emailMasked: maskEmail(email),
      match,
      fromAccount: userId !== null,
      mine: userId === viewer.id,
      points: scorePrediction(record, match),
    };
  }

  async function withMatch(record: PredictionRecord, viewer: UserRecord) {
    const match = await source.findMatch(record.matchId);
    return match ? toPublic(record, match, viewer) : null;
  }

  async function getOwned(id: string, viewer: UserRecord) {
    const current = await store.get(id);
    if (!current) throw notFound(`Palpite "${id}" não encontrado.`);
    if (current.userId === null) {
      throw forbidden("Este palpite é antigo, de antes do login com Google, e não pode mais ser alterado.");
    }
    if (current.userId !== viewer.id) {
      throw forbidden("Só quem fez este palpite pode alterá-lo. Entre com a mesma conta Google.");
    }
    return current;
  }

  async function assertValid(input: PredictionInput, viewer: UserRecord, ignoreId?: string) {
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
    if (await store.hasDuplicate({ matchId: input.matchId, userId: viewer.id, ignoreId })) {
      throw conflict("Você já tem um palpite para essa partida.", {
        matchId: "Você já palpitou nesta partida. Edite o palpite existente.",
      });
    }
    return match;
  }

  return {
    /** Os palpites da conta, do mais novo para o mais antigo. */
    async list(viewer: UserRecord, matchId?: string): Promise<Prediction[]> {
      const records = (await store.listByUsers([viewer.id])).filter((p) => !matchId || p.matchId === matchId);
      const predictions = await Promise.all(records.map((record) => withMatch(record, viewer)));
      return predictions.filter((p): p is Prediction => p !== null);
    },

    async create(input: PredictionInput, viewer: UserRecord): Promise<Prediction> {
      const match = await assertValid(input, viewer);
      const now = new Date().toISOString();
      const record: PredictionRecord = {
        id: randomUUID(),
        userId: viewer.id,
        name: viewer.name,
        email: viewer.email,
        ...input,
        comment: input.comment ?? "",
        createdAt: now,
        updatedAt: now,
      };
      await store.insert(record);
      return toPublic(record, match, viewer);
    },

    /** Confere se o palpite existe e é da pessoa, antes de validar o corpo. */
    async assertCanChange(id: string, viewer: UserRecord) {
      await getOwned(id, viewer);
    },

    async update(id: string, input: PredictionInput, viewer: UserRecord): Promise<Prediction> {
      const current = await getOwned(id, viewer);
      const match = await assertValid(input, viewer, id);
      const record: PredictionRecord = {
        ...current,
        ...input,
        name: viewer.name,
        email: viewer.email,
        comment: input.comment ?? "",
        updatedAt: new Date().toISOString(),
      };
      await store.update(record);
      return toPublic(record, match, viewer);
    },

    async remove(id: string, viewer: UserRecord) {
      await getOwned(id, viewer);
      await store.remove(id);
    },

    async reset() {
      await store.clear();
    },
  };
}
