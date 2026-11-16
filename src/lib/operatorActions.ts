import { ApiError } from '@/lib/apiClient';

/** Atendimento em curso (chamada/em atendimento). Pausada não conta: o operador não está com o paciente. */
const ATTENDING_STATUSES = ['called', 'in_service'];

interface OwnedTicket {
  status: string;
  operatorId?: number | null;
}

/** O operador tem senha chamada/em atendimento? (usado para suspender a liberação por ociosidade). */
export function hasActiveTicketOf(tickets: OwnedTicket[], userId: number | null): boolean {
  if (userId === null) return false;
  return tickets.some((t) => t.operatorId === userId && ATTENDING_STATUSES.includes(t.status));
}

/** Mensagem exibível de uma falha em ação do operador (a API já devolve texto em pt-BR). */
export function operatorActionErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.message) return error.message;
  return 'Não foi possível concluir a ação. Verifique sua conexão e tente novamente.';
}

export interface FinishOptionCopy {
  label: string;
  description: string;
}

/**
 * Rótulo da opção "seguir" no diálogo de decisão ao finalizar a senha.
 * hasNextStep: true = há próxima etapa; false = última etapa; undefined = o backend não informou.
 */
export function finishOptionCopy(hasNextStep: boolean | undefined): FinishOptionCopy {
  if (hasNextStep === true) {
    return { label: 'Passar para a próxima etapa', description: 'O atendimento foi realizado e a senha segue para a próxima etapa.' };
  }
  if (hasNextStep === false) {
    return { label: 'Concluir atendimento', description: 'O atendimento foi realizado e a senha é encerrada como concluída.' };
  }
  return { label: 'Finalizar e passar para frente', description: 'O atendimento foi realizado e a senha segue o fluxo normal.' };
}
