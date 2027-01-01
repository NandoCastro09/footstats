import { z } from "zod";
import { DEFAULT_COMPETITION } from "../../data/competitions.js";

export const groupBodySchema = z.object(
  {
    name: z
      .string({ required_error: "Dê um nome ao bolão.", invalid_type_error: "Dê um nome ao bolão." })
      .trim()
      .min(3, "O nome precisa ter pelo menos 3 caracteres.")
      .max(40, "O nome pode ter no máximo 40 caracteres."),
    competition: z.string().trim().toUpperCase().default(DEFAULT_COMPETITION),
  },
  { required_error: "O corpo da requisição é obrigatório." }
);

export type GroupInput = z.infer<typeof groupBodySchema>;

/** Renomear: só o nome, com as mesmas regras de quando o bolão é criado. */
export const groupRenameSchema = groupBodySchema.pick({ name: true });

export type GroupRenameInput = z.infer<typeof groupRenameSchema>;

export const groupParamsSchema = z.object({ id: z.string().min(1) });

export const inviteParamsSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{6,12}$/, "Código de convite inválido."),
});
