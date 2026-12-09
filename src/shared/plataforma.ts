import { z } from "zod";
import { PASSWORD_MAX, PASSWORD_MIN } from "./auth";

/** Empresa operadora (EmpresaDto do back). */
export const empresaSchema = z.object({
  id: z.number(), nome: z.string(), slug: z.string(), cnpj: z.string().nullable(), isActive: z.boolean(), permissoesTeto: z.array(z.string()),
});
export type Empresa = z.infer<typeof empresaSchema>;

export const empresaListSchema = z.object({ items: z.array(empresaSchema) });

export const catalogoSchema = z.object({
  modulos: z.array(z.object({
    modulo: z.string(),
    permissoes: z.array(z.object({ key: z.string(), descricao: z.string(), platformOnly: z.boolean() })),
  })),
});
export type Catalogo = z.infer<typeof catalogoSchema>;

/** Mesma regra do back: 3 a 40 caracteres, minúsculas/números/hífen, sem hífen nas pontas. */
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;

/** Só os dígitos do CNPJ (o banco exige exatamente 14). */
export const cnpjDigits = (v: string | null | undefined): string => (v ?? "").replace(/\D/g, "");

/** CNPJ opcional: vazio vira `undefined`; preenchido precisa ter 14 dígitos e segue só com os dígitos. */
export const cnpjField = z.string().optional()
  .transform((v) => cnpjDigits(v))
  .refine((d) => d.length === 0 || d.length === 14, "CNPJ inválido: informe 14 dígitos")
  .transform((d) => (d.length === 0 ? undefined : d));

export const empresaCreateSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome da empresa").max(120),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, "3 a 40 caracteres: letras minúsculas, números e hífen"),
  cnpj: cnpjField,
  permissoesTeto: z.array(z.string()).min(1, "Escolha ao menos uma permissão para a empresa"),
  admin: z.object({
    nome: z.string().trim().min(2, "Informe o nome do administrador").max(120),
    email: z.string().trim().min(1, "Informe o e-mail").email("E-mail inválido").max(254),
    senhaInicial: z.string().min(PASSWORD_MIN, `Mínimo de ${PASSWORD_MIN} caracteres`).max(PASSWORD_MAX),
  }),
});
export type EmpresaCreateInput = z.infer<typeof empresaCreateSchema>;
