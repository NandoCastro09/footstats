import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  DATA_SOURCE: z.enum(["auto", "football-data", "mock"]).default("auto"),
  FOOTBALL_DATA_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  API_FOOTBALL_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  // Postgres onde ficam contas e palpites. Sem ele, tudo fica na memória e some ao reiniciar.
  DATABASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  // ID do cliente OAuth do Google (termina em .apps.googleusercontent.com). Sem ele, o login fica desligado.
  GOOGLE_CLIENT_ID: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  // Segredo que assina as sessões. Em produção, um texto aleatório longo (32+ caracteres).
  SESSION_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === "production" && env.GOOGLE_CLIENT_ID && (env.SESSION_SECRET?.length ?? 0) < 32) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["SESSION_SECRET"],
      message: "obrigatório em produção quando o login está ligado (32+ caracteres)",
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Variáveis de ambiente inválidas: ${issues}`);
  }
  return parsed.data;
}
