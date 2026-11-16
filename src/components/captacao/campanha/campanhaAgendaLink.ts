/** Lógica pura de vincular/desvincular agenda comum a uma campanha (sem React). */
import { ApiError } from "@/lib/apiClient";
import type { Agenda } from "@/shared/captacao";
import type { CampaignDto } from "@/shared/captacaoCampanha";
import { errorMessage } from "../captacaoLogic";

type CampaignScope = Pick<CampaignDto, "unitId" | "serviceId" | "timezone" | "effectiveStatus">;

/** Agendas que podem ser vinculadas: sem campanha e com a mesma unidade, serviço e fuso da campanha (o back revalida). */
export function eligibleAgendas(agendas: Agenda[], campanha: CampaignScope): Agenda[] {
  return agendas.filter(
    (a) => a.campanhaId == null && a.unitId === campanha.unitId && a.serviceId === campanha.serviceId && a.timezone === campanha.timezone,
  );
}

/** Vincular esconde a agenda do público até a campanha abrir: vale se a agenda está ACTIVE ou a campanha ainda não está no ar. */
export function linkNeedsWarning(agenda: Pick<Agenda, "status">, campanha: Pick<CampaignDto, "effectiveStatus">): boolean {
  return agenda.status === "ACTIVE" || campanha.effectiveStatus !== "ACTIVE";
}

export const LINK_WARNING =
  "Ao vincular, a agenda ficará invisível ao público até a campanha abrir (campanha ativa, dentro do período e da janela de inscrição). " +
  "O histórico de agendamentos desta agenda passa a contar nos indicadores da campanha.";

export const UNLINK_WARNING =
  "Ao desvincular, a oferta pública desta agenda deixa de ser limitada pela campanha (período e status) e o histórico de " +
  "agendamentos dela sai dos indicadores da campanha. Nenhum agendamento é alterado.";

/** Desvincular de campanha encerrada/cancelada com a agenda ACTIVE a reabre ao público na hora (sem o limite da campanha). */
export const UNLINK_REOPEN_WARNING = "Atenção: esta agenda está ativa e a campanha já está encerrada ou cancelada. Ao desvincular, a agenda voltará a ser ofertada ao público imediatamente.";

export function unlinkWarning(agenda: { status: string }, campanha: Pick<CampaignDto, "effectiveStatus">): string {
  const closed = campanha.effectiveStatus === "ENDED" || campanha.effectiveStatus === "CANCELLED";
  return closed && agenda.status === "ACTIVE" ? `${UNLINK_REOPEN_WARNING} ${UNLINK_WARNING}` : UNLINK_WARNING;
}

const RELOAD_CODES = ["AGENDA_ALREADY_LINKED", "AGENDA_NOT_FOUND", "CAMPAIGN_CLOSED", "APPOINTMENTS_OUTSIDE_PERIOD"];

/** Erros de domínio que indicam estado desatualizado na tela: recarregar a lista/campanha. */
export const linkErrorNeedsReload = (e: unknown): boolean => e instanceof ApiError && !!e.code && RELOAD_CODES.includes(e.code);

const outsideCount = (e: ApiError): number | null => {
  const n = (e.body as { appointmentsOutside?: unknown } | undefined)?.appointmentsOutside;
  return typeof n === "number" ? n : null;
};

/** Mensagem clara para os erros de domínio do vínculo; o resto usa a mensagem do servidor. */
export function agendaLinkError(e: unknown): string {
  if (e instanceof ApiError) {
    switch (e.code) {
      case "AGENDA_ALREADY_LINKED":
        return "Esta agenda já está vinculada a outra campanha. Desvincule-a de lá antes de vincular a esta.";
      case "APPOINTMENTS_OUTSIDE_PERIOD": {
        const n = outsideCount(e);
        return `${n == null ? "Há agendamentos" : `${n} agendamento(s)`} desta agenda fora do período da campanha. Reagende ou cancele-os antes de vincular.`;
      }
      case "CAMPAIGN_CLOSED":
        return "A campanha está encerrada ou cancelada e não recebe agendas.";
      case "AGENDA_NOT_FOUND":
        return "Esta agenda não existe mais. A lista foi atualizada.";
      case "VALIDATION_ERROR":
        if (e.fields && Object.keys(e.fields).length) {
          return `A agenda precisa ter a mesma unidade, serviço e fuso da campanha (${Object.values(e.fields).join("; ")}).`;
        }
    }
  }
  return errorMessage(e);
}
