/** Lógica pura dos Tipos de Ação da Captação (sem React): validação espelhando o back, textos e leitura dos erros 409. */
import { ApiError } from "@/lib/apiClient";
import { ACTION_TYPE_LIMITS as L, ActionTypeDtoSchema, type ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { apiFields } from "../captacaoLogic";

/** Mesma normalização do back (normalizeNameKey): sem acento, caixa e espaços repetidos. */
export const typeNameKey = (v: string): string => v.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

export const MSG_NAME_REQUIRED = "Dê um nome ao tipo.";
export const MSG_NAME_DUPLICATE = "Já existe um tipo com esse nome.";

/** Erro do campo nome (null = ok). `ignoreId` = o tipo em edição (pode manter o próprio nome). Mensagens do protótipo. */
export function validateTypeName(nome: string, others: readonly Pick<ActionTypeDto, "id" | "nome">[], ignoreId?: number): string | null {
  const clean = nome.trim();
  if (!clean) return MSG_NAME_REQUIRED;
  if (clean.length < L.nome.min) return `O nome deve ter ao menos ${L.nome.min} caracteres.`;
  const key = typeNameKey(clean);
  return others.some((t) => t.id !== ignoreId && typeNameKey(t.nome) === key) ? MSG_NAME_DUPLICATE : null;
}

/** Corpo de POST/PATCH: nome aparado; descrição vazia vira null (no PATCH, limpa). */
export const toTypePayload = (nome: string, descricao: string): { nome: string; descricao: string | null } => ({
  nome: nome.trim().replace(/\s+/g, " "),
  descricao: descricao.trim() || null,
});

/** "Nenhuma" / "1 campanha" / "N campanhas". */
export const usageText = (n: number): string => (n === 0 ? "Nenhuma" : `${n} campanha${n !== 1 ? "s" : ""}`);

/** Texto do bloco "Como aparece na campanha": "Nome: descrição" (só o nome sem descrição). */
export const previewText = (nome: string, descricao: string | null | undefined): string => {
  const n = nome.trim();
  const d = (descricao ?? "").trim();
  return d ? `${n}: ${d}` : n;
};

/** Tipos ativos (exceto o de nome "Outro", que tem o botão "+ Outro"), mais o escolhido (mesmo inativo). */
export const selectableTypes = (all: readonly ActionTypeDto[], currentId?: number | null): ActionTypeDto[] =>
  all.filter((t) => (t.ativo || t.id === currentId) && (t.id === currentId || typeNameKey(t.nome) !== "outro"));

/** 409 ACTION_TYPE_CONFLICT (nome repetido), com o tipo existente quando o corpo o traz. */
export function typeConflictOf(err: unknown): { existing: ActionTypeDto | null } | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  if (err.code !== "ACTION_TYPE_CONFLICT" && !("nome" in apiFields(err))) return null;
  const body = typeof err.body === "object" && err.body !== null ? (err.body as Record<string, unknown>) : {};
  const parsed = ActionTypeDtoSchema.safeParse(body.existing);
  return { existing: parsed.success ? parsed.data : null };
}

/** 409 TYPE_IN_USE (exclusão de tipo usado): quantas campanhas o usam; null para qualquer outro erro. */
export function typeInUseCount(err: unknown): number | null {
  if (!(err instanceof ApiError) || err.status !== 409 || err.code !== "TYPE_IN_USE") return null;
  const n = typeof err.body === "object" && err.body !== null ? (err.body as Record<string, unknown>).campaignCount : undefined;
  return typeof n === "number" ? n : 0;
}

export interface DeleteCopy {
  inUse: boolean;
  title: string;
  text: string;
  cancelLabel: string;
  /** Em uso e já inativo: "Entendi" (só fecha, sem ação). */
  confirmLabel: string;
}

/** Texto do diálogo de exclusão. Em uso: não exclui, oferece desativar (ou "Entendi" se já inativo). */
export function deleteCopy(t: Pick<ActionTypeDto, "nome" | "campaignCount" | "ativo">): DeleteCopy {
  if (t.campaignCount === 0) {
    return { inUse: false, title: "Excluir tipo de ação?", text: `O tipo ${t.nome} será excluído. Nenhuma campanha usa este tipo.`, cancelLabel: "Cancelar", confirmLabel: "Excluir tipo" };
  }
  return {
    inUse: true,
    title: "Não é possível excluir",
    text: `O tipo ${t.nome} é usado em ${t.campaignCount} ${t.campaignCount === 1 ? "campanha" : "campanhas"}. Para que ele não apareça mais como opção, desative-o. As campanhas que já o usam continuam como estão.`,
    cancelLabel: "Voltar",
    confirmLabel: t.ativo ? "Desativar tipo" : "Entendi",
  };
}
