/** Código do tipo de prioridade do sistema usado nas senhas geradas pelo check-in de agendamento (Captação). */
export const SCHEDULED_PRIORITY_CODE = 'scheduled';

/** Tipos do sistema: não podem ser excluídos, desativados nem ter o código alterado. */
export const SYSTEM_PRIORITY_CODES: readonly string[] = [SCHEDULED_PRIORITY_CODE];

export const isSystemPriority = (code: string | undefined | null): boolean =>
  !!code && SYSTEM_PRIORITY_CODES.includes(code.toLowerCase());

/** Tipos que o cidadão pode escolher no totem: o "agendado" só nasce do check-in. */
export const offerablePriorities = <T extends { code: string }>(types: T[]): T[] =>
  types.filter((t) => t.code.toLowerCase() !== SCHEDULED_PRIORITY_CODE);
