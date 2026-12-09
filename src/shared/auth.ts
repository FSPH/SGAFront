import { z } from "zod";

/** Política de senha do back (identidade): mínimo 10 caracteres, teto 128. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const loginSchema = z.object({
  slug: z.string().trim().max(60, "Empresa muito longa").optional(),
  email: z.string().trim().min(1, "Informe o e-mail").max(254, "E-mail muito longo").email("E-mail inválido"),
  senha: z.string().min(1, "Informe a senha").max(PASSWORD_MAX, "Senha muito longa"),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const trocarSenhaSchema = z
  .object({
    senhaAtual: z.string().min(1, "Informe a senha atual").max(PASSWORD_MAX),
    novaSenha: z.string().min(PASSWORD_MIN, `A nova senha deve ter ao menos ${PASSWORD_MIN} caracteres`).max(PASSWORD_MAX, `No máximo ${PASSWORD_MAX} caracteres`)
      .refine((v) => v.trim().length > 0, "Senha inválida"),
    confirmar: z.string(),
  })
  .refine((v) => v.novaSenha === v.confirmar, { path: ["confirmar"], message: "A confirmação não confere com a nova senha" })
  .refine((v) => v.novaSenha !== v.senhaAtual, { path: ["novaSenha"], message: "A nova senha deve ser diferente da atual" });

/** Resposta de /api/auth/me e dos logins (MeDto do back). */
export const meSchema = z.object({
  usuario: z.object({
    id: z.number(), nome: z.string(), email: z.string(),
    isEmpresaAdmin: z.boolean(), isSuperAdmin: z.boolean(), mustChangePassword: z.boolean(),
  }),
  empresa: z.object({ id: z.number(), nome: z.string(), slug: z.string() }).nullable(),
  permissoes: z.array(z.string()),
});
export type Me = z.infer<typeof meSchema>;

const waitText = (seconds?: number) => {
  if (!seconds || seconds < 1) return "alguns minutos";
  if (seconds < 90) return `${Math.ceil(seconds)} segundos`;
  return `${Math.ceil(seconds / 60)} minutos`;
};

/** Mensagem de login para o usuário. 401 é sempre genérico (o back não distingue inexistente/senha errada/bloqueado). */
export function loginErrorMessage(error: unknown): string {
  const e = error as { status?: unknown; retryAfterSeconds?: unknown } | null;
  const status = typeof e?.status === "number" ? e.status : undefined;
  if (status === 429) return `Muitas tentativas de entrada. Aguarde ${waitText(typeof e?.retryAfterSeconds === "number" ? e.retryAfterSeconds : undefined)} e tente novamente.`;
  if (status === 401) return "Credenciais inválidas. Confira empresa, e-mail e senha. Após várias tentativas erradas a conta é bloqueada temporariamente.";
  if (status === 400 || status === 422) return "Confira os dados informados.";
  if (status === 404) return "O login com conta própria não está habilitado neste servidor.";
  if (status !== undefined) return "Não foi possível entrar agora. Tente novamente em instantes.";
  return "Não foi possível conectar ao servidor. Verifique a conexão e tente novamente.";
}
