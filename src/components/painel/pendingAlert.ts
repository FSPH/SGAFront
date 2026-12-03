import { formatTime } from "@/components/captacao/captacaoLogic";
import type { AdminDayAppointmentPage } from "@/shared/captacao";
import type { LiveDashboard } from "@/services/liveService";

/**
 * Alerta "agendados aguardando confirmação" do Painel. Vem da Captação (o módulo Chamada não lê a Captação),
 * então é montado aqui a partir dos agendamentos do dia na situação PENDENTE_CONFIRMACAO. Só usa total e horários.
 */
export function pendingConfirmationAlert(page: AdminDayAppointmentPage): LiveDashboard["alerts"][number] | null {
  if (page.total <= 0) return null;
  const times = [...new Set(page.items.map((a) => formatTime(a.slotStart, a.agendaTimezone)))].sort();
  const shown = times.slice(0, 3);
  const text = shown.length === 0 ? "Confirme com os doadores" : `Horários das ${shown.join(", ").replace(/, ([^,]*)$/, " e $1")}${times.length > shown.length ? " e outros" : ""}`;
  return {
    kind: "info",
    title: page.total === 1 ? "1 agendado aguardando confirmação" : `${page.total} agendados aguardando confirmação`,
    text,
    target: "agendados",
  };
}
