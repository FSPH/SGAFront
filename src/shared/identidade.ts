import { z } from "zod";
import { PASSWORD_MAX, PASSWORD_MIN } from "./auth";

/**
 * Contratos de papéis e usuários da empresa (modo local; DTOs do back em SGABack/src/modules/identidade/application/dto.ts e
 * PermissaoCatalogService). O back é a autoridade: estes schemas validam a resposta e o formulário antes de enviar.
 */

export const permissaoSchema = z.object({
  key: z.string(),
  descricao: z.string(),
  platformOnly: z.boolean().default(false),
  /** Chaves que esta concede por implicação (escrever/gerir => ler). */
  implica: z.array(z.string()).default([]),
  /** Só no catálogo de /api/admin: o ator pode conceder esta chave (possui e está no teto)? Ausente = sem restrição conhecida. */
  concedivel: z.boolean().optional(),
});
export type Permissao = z.infer<typeof permissaoSchema>;

export const catalogoPermissoesSchema = z.object({
  modulos: z.array(z.object({ modulo: z.string(), permissoes: z.array(permissaoSchema) })),
});
export type CatalogoPermissoes = z.infer<typeof catalogoPermissoesSchema>;

export const roleSchema = z.object({
  id: z.number(),
  nome: z.string(),
  descricao: z.string().nullable(),
  permissoes: z.array(z.string()),
  usuarios: z.number(),
});
export type Role = z.infer<typeof roleSchema>;
export const roleListSchema = z.object({ items: z.array(roleSchema) });

export const ROLE_NOME_MIN = 2;
export const ROLE_NOME_MAX = 60;
export const ROLE_DESCRICAO_MAX = 300;

export const roleFormSchema = z.object({
  nome: z.string().trim().min(ROLE_NOME_MIN, `Informe o nome do papel (mínimo ${ROLE_NOME_MIN} caracteres)`).max(ROLE_NOME_MAX, `No máximo ${ROLE_NOME_MAX} caracteres`),
  descricao: z.string().trim().max(ROLE_DESCRICAO_MAX, `No máximo ${ROLE_DESCRICAO_MAX} caracteres`).optional(),
  permissoes: z.array(z.string()),
});
export type RoleFormInput = z.infer<typeof roleFormSchema>;

export const usuarioSchema = z.object({
  id: z.number(),
  empresaId: z.number().nullable(),
  nome: z.string(),
  email: z.string(),
  isActive: z.boolean(),
  isEmpresaAdmin: z.boolean(),
  isSuperAdmin: z.boolean().default(false),
  mustChangePassword: z.boolean(),
  bloqueado: z.boolean(),
  bloqueadoAte: z.string().nullable(),
  ultimoLoginEm: z.string().nullable(),
  roleIds: z.array(z.number()),
  grants: z.array(z.string()),
  denies: z.array(z.string()),
});
export type Usuario = z.infer<typeof usuarioSchema>;
export const usuarioListSchema = z.object({ items: z.array(usuarioSchema), total: z.number() });

export const USER_NOME_MIN = 2;
export const USER_NOME_MAX = 120;

const nomeField = z.string().trim().min(USER_NOME_MIN, `Informe o nome (mínimo ${USER_NOME_MIN} caracteres)`).max(USER_NOME_MAX, `No máximo ${USER_NOME_MAX} caracteres`);
const emailField = z.string().trim().min(1, "Informe o e-mail").email("E-mail inválido").max(254, "E-mail muito longo");
export const senhaProvisoriaSchema = z.string()
  .min(PASSWORD_MIN, `Mínimo de ${PASSWORD_MIN} caracteres`).max(PASSWORD_MAX, `No máximo ${PASSWORD_MAX} caracteres`)
  .refine((v) => v.trim().length > 0, "Senha inválida");

export const usuarioCreateSchema = z.object({
  nome: nomeField,
  email: emailField,
  senhaInicial: senhaProvisoriaSchema,
  isEmpresaAdmin: z.boolean(),
  roleIds: z.array(z.number()),
  grants: z.array(z.string()),
  denies: z.array(z.string()),
});
export type UsuarioCreateInput = z.infer<typeof usuarioCreateSchema>;

export const usuarioEditSchema = z.object({ nome: nomeField, email: emailField });

export const redefinirSenhaSchema = z.object({
  novaSenha: senhaProvisoriaSchema,
  confirmar: z.string(),
}).refine((v) => v.novaSenha === v.confirmar, { path: ["confirmar"], message: "A confirmação não confere com a senha" });

export const empresaTetoSchema = z.object({ permissoes: z.array(z.string()).min(1, "Escolha ao menos uma permissão para a empresa") });
