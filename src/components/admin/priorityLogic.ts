import type { PriorityType, Service } from "@/shared/types";

export const NORMAL_LEVEL = 0;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 99;

/** Quantos serviços aceitam esta prioridade (pelo `priority_criteria` de cada serviço). */
export function usageCount(code: string, services: readonly Pick<Service, "priority_criteria">[]): number {
  const wanted = code.trim().toLowerCase();
  return services.filter((s) => (s.priority_criteria ?? "").split(",").map((c) => c.trim().toLowerCase()).includes(wanted)).length;
}

/** "Aceita em 2 serviços." / aviso de que ainda não aparece no totem. */
export function usageText(uso: number): string {
  if (uso > 0) return `Aceita em ${uso} ${uso === 1 ? "serviço" : "serviços"}.`;
  return "Ainda não é aceita em nenhum serviço, então não aparece no totem.";
}

/** Dica sob o campo de nível: quem esta prioridade passa na frente. */
export function levelHint(level: number): string {
  if (!Number.isInteger(level) || level < MIN_LEVEL) return "Informe um nível de 1 em diante. O 0 é o atendimento normal.";
  const below: number[] = [];
  for (let k = level - 1; k >= NORMAL_LEVEL; k--) below.push(k);
  const list = below.length > 1 ? `${below.slice(0, -1).join(", ")} e ${below[below.length - 1]}` : String(below[0]);
  return `Chamada antes dos níveis ${list}. No mesmo nível, vale a ordem de chegada.`;
}

export interface PriorityFormValues { name: string; code: string; level: string; order: string; description: string; icon: string }

const CODE_RE = /^[A-Za-z0-9_]+$/;

/** Erros por campo (vazio = válido). */
export function validatePriority(v: PriorityFormValues, takenCodes: readonly string[], ownCode?: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.name.trim().length < 2) e.name = "Informe o nome (pelo menos 2 letras).";
  const code = v.code.trim();
  if (!code) e.code = "Informe o código único.";
  else if (!CODE_RE.test(code)) e.code = "Use só letras, números e _ (sem espaço).";
  else if (code.toLowerCase() !== (ownCode ?? "").toLowerCase() && takenCodes.some((c) => c.toLowerCase() === code.toLowerCase())) e.code = "Já existe uma prioridade com este código.";
  const level = Number(v.level);
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) e.level = `O nível é um número inteiro de ${MIN_LEVEL} a ${MAX_LEVEL}.`;
  const order = Number(v.order);
  if (!Number.isInteger(order) || order < 0) e.order = "A ordem é um número inteiro, 0 ou maior.";
  return e;
}

/** Texto do diálogo de exclusão conforme o uso. */
export function deleteCopy(uso: number): { text: string; inUse: boolean } {
  if (uso > 0) {
    return {
      inUse: true,
      text: `Ela está em uso em ${uso} ${uso === 1 ? "serviço" : "serviços"} e no histórico de atendimentos. Para não perder esse histórico, prefira desativar. Excluir remove a prioridade dos serviços e não pode ser desfeito.`,
    };
  }
  return { inUse: false, text: "Ela não está em uso. Esta ação não pode ser desfeita." };
}

/** Linhas do cadastro: tipos reais por ordem de exibição (a ordem do totem), depois o nível 0 fixo. */
export const sortPriorities = (list: readonly PriorityType[]): PriorityType[] =>
  [...list].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.name.localeCompare(b.name, "pt-BR"));

/** Atalhos de busca do seletor de ícones. */
export const ICON_SHORTCUTS: readonly { label: string; query: string }[] = [
  { label: "Todos", query: "" }, { label: "Pessoas", query: "user" }, { label: "Acessibilidade", query: "accessibility" },
  { label: "Saúde", query: "heart" }, { label: "Bebê", query: "baby" }, { label: "Mãos", query: "hand" }, { label: "Destaque", query: "star" },
];

const PT: Record<string, string> = {
  coracao: "heart", saude: "heart", bebe: "baby", gestante: "baby", crianca: "baby", idoso: "person-standing", pessoa: "user", pessoas: "users",
  familia: "users", cadeira: "accessibility", deficiencia: "accessibility", acessibilidade: "accessibility", mao: "hand", estrela: "star",
  leite: "milk", olho: "eye", ouvido: "ear", senha: "ticket", medico: "stethoscope", sangue: "droplet",
};
const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Nomes de ícone que combinam com a busca (aceita português: "coração", "bebê"). */
export function searchIcons(names: readonly string[], query: string): string[] {
  const q = fold(query);
  const term = PT[q] ?? q;
  return term ? names.filter((n) => n.includes(term)) : [...names];
}

