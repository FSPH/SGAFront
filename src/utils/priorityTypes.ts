/** Código do tipo de prioridade do sistema usado nas senhas geradas pelo check-in de agendamento (Captação). */
export const SCHEDULED_PRIORITY_CODE = 'scheduled';

/** Tipos do sistema: não podem ser excluídos, desativados nem ter o código alterado. */
export const SYSTEM_PRIORITY_CODES: readonly string[] = [SCHEDULED_PRIORITY_CODE];

export const isSystemPriority = (code: string | undefined | null): boolean =>
  !!code && SYSTEM_PRIORITY_CODES.includes(code.toLowerCase());

/** Tipos que o cidadão pode escolher no totem: o "agendado" só nasce do check-in. */
export const offerablePriorities = <T extends { code: string }>(types: T[]): T[] =>
  types.filter((t) => t.code.toLowerCase() !== SCHEDULED_PRIORITY_CODE);

/**
 * Tipos de prioridade aceitos por um serviço: sem `priority_criteria` vale qualquer um; senão só os códigos listados (CSV).
 * Mesma regra do totem (que mantém a própria cópia local: dívida, para não alterar o /totem público).
 */
export const prioritiesForService = <T extends { code: string }>(types: T[], service: { priority_criteria: string | null } | null | undefined): T[] => {
  if (!service?.priority_criteria) return types;
  const allowed = service.priority_criteria.split(",").map((c) => c.trim());
  return types.filter((t) => allowed.includes(t.code));
};

/** Nome de ícone Lucide aceito (letras minúsculas, números e hífen), o mesmo formato validado no back. */
export const ICON_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
