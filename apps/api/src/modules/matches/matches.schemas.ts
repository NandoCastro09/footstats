import { z } from "zod";

export const matchesQuerySchema = z.object({
  competition: z.string().optional(),
  status: z
    .enum(["live", "finished", "scheduled"], {
      errorMap: () => ({ message: "Use live, finished ou scheduled." }),
    })
    .optional(),
  search: z
    .string()
    .trim()
    .max(50, "A busca pode ter no máximo 50 caracteres.")
    .optional(),
  round: z.coerce
    .number({ invalid_type_error: "A rodada deve ser um número." })
    .int("A rodada deve ser um número inteiro.")
    .min(1, "A rodada mínima é 1.")
    .max(60, "A rodada máxima é 60.")
    .optional(),
});

export const roundsQuerySchema = z.object({ competition: z.string().optional() });

export const matchParamsSchema = z.object({
  id: z.string().min(1),
});

export type MatchesQuery = z.infer<typeof matchesQuerySchema>;
