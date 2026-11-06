import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "./testFixtures";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: {
    listAppointments: vi.fn(), getAppointment: vi.fn(), cancelAppointment: vi.fn(), setAttendance: vi.fn(),
    anonymizeAppointment: vi.fn(), resendEmail: vi.fn(), cancelSameIp: vi.fn(),
  },
}));

import { captacaoService } from "@/services/captacaoService";
import type { AppointmentDetail, AppointmentListItem } from "@/shared/captacao";
import { AppointmentsPanel } from "./AppointmentsPanel";

// Só o Date é falso: "agora" fixo antes dos horários dos fixtures (o resto dos timers segue real para o RTL).
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-01T12:00:00.000Z")); });
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

const item: AppointmentListItem = {
  id: 55, agendaId: 7, slotStart: "2026-11-03T11:00:00.000Z", slotDate: "2026-11-03", status: "AGENDADO",
  donorName: "Maria Silva", donorEmail: "maria@example.com", donorPhone: null, donorCpf: "***.982.247-**",
  createdAt: "2026-10-29T10:00:00.000Z", confirmExpiresAt: null, confirmedAt: "2026-10-29T10:05:00.000Z", cancelledAt: null, anonymized: false,
};
const detail: AppointmentDetail = {
  ...item, donorCpf: "52998224725", donorBirthDate: "1990-05-01", consentVersion: "1", consentAt: "2026-10-29T10:00:00.000Z",
  consentNoticeSha256: "a".repeat(64), healthConsentAt: null, healthConsentSha256: null, guardianConsentAt: null, guardianConsentSha256: null,
  sameIpActive: 0,
  questionarioVersion: 2,
  respostas: [{ key: "jejum", text: "Está em jejum?", type: "BOOLEAN", value: false }],
  emails: [
    { id: 900, kind: "CONFIRMATION", status: "FAILED", attempts: 5, lastError: "SMTP_TIMEOUT", nextAttemptAt: null, sentAt: null, createdAt: "2026-10-29T10:00:00.000Z" },
    { id: 901, kind: "CANCELLATION", status: "SKIPPED", attempts: 0, lastError: null, nextAttemptAt: null, sentAt: null, createdAt: "2026-10-29T10:00:00.000Z" },
  ],
};
const pending: AppointmentDetail = {
  ...detail, status: "PENDENTE_CONFIRMACAO", confirmedAt: null, confirmExpiresAt: "2026-11-01T12:30:00.000Z", respostas: [],
  emails: [{ id: 902, kind: "CONFIRMATION_REQUEST", status: "SENT", attempts: 1, lastError: null, nextAttemptAt: null, sentAt: "2026-11-01T12:00:05.000Z", createdAt: "2026-11-01T12:00:00.000Z" }],
};

async function openDetail(d: AppointmentDetail, listItem: AppointmentListItem = item) {
  vi.mocked(captacaoService.listAppointments).mockResolvedValue({ items: [listItem], total: 1, page: 1, limit: 20 });
  vi.mocked(captacaoService.getAppointment).mockResolvedValue(d);
  render(<AppointmentsPanel agendaId={7} timezone="America/Sao_Paulo" />);
  fireEvent.click(await screen.findByRole("button", { name: /Detalhes do agendamento/ }));
  const dialog = await screen.findByRole("dialog", { name: "Agendamento" });
  await within(dialog).findByText("Doador");
  return dialog;
}

describe("AppointmentsPanel", () => {
  it("lista com CPF mascarado, paginação e filtro de situação", async () => {
    vi.mocked(captacaoService.listAppointments).mockResolvedValue({ items: [item], total: 45, page: 1, limit: 20 });
    render(<AppointmentsPanel agendaId={7} timezone="America/Sao_Paulo" />);
    expect(await screen.findByText("Maria Silva")).toBeInTheDocument();
    expect(screen.getByText("***.982.247-**")).toBeInTheDocument();
    expect(screen.getByText(/página 1 de 3/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Próxima/ }));
    await waitFor(() => expect(captacaoService.listAppointments).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 2 })));
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "FALTOU" } });
    await waitFor(() => expect(captacaoService.listAppointments).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 1, status: "FALTOU" })));
  });

  it("filtro oferece os status do double opt-in e a lista mostra o prazo do pendente", async () => {
    vi.mocked(captacaoService.listAppointments).mockResolvedValue({
      items: [{ ...item, id: 56, status: "PENDENTE_CONFIRMACAO", confirmedAt: null, confirmExpiresAt: "2026-11-01T12:30:00.000Z" }, { ...item, id: 57, status: "EXPIRADO", confirmedAt: null }],
      total: 2, page: 1, limit: 20,
    });
    render(<AppointmentsPanel agendaId={7} timezone="America/Sao_Paulo" />);
    expect(await screen.findByText("Aguardando confirmação", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Expirado", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText(/confirma até 01\/11\/2026/)).toBeInTheDocument();

    const select = screen.getByLabelText("Situação");
    expect(within(select).getByRole("option", { name: "Aguardando confirmação" })).toHaveValue("PENDENTE_CONFIRMACAO");
    expect(within(select).getByRole("option", { name: "Expirado" })).toHaveValue("EXPIRADO");
    fireEvent.change(select, { target: { value: "PENDENTE_CONFIRMACAO" } });
    await waitFor(() => expect(captacaoService.listAppointments).toHaveBeenLastCalledWith(7, expect.objectContaining({ status: "PENDENTE_CONFIRMACAO" })));
  });

  it("estado vazio quando não há agendamentos", async () => {
    vi.mocked(captacaoService.listAppointments).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    render(<AppointmentsPanel agendaId={7} timezone="America/Sao_Paulo" />);
    expect(await screen.findByText(/Nenhum agendamento/)).toBeInTheDocument();
  });

  it("detalhe: respostas, CPF oculto por padrão, status dos e-mails e reenvio do que falhou", async () => {
    vi.mocked(captacaoService.resendEmail).mockResolvedValue({ id: 900, status: "PENDING" });
    const dialog = await openDetail(detail);
    expect(within(dialog).getByText("Está em jejum?")).toBeInTheDocument();
    expect(within(dialog).getByText("Não")).toBeInTheDocument();
    expect(within(dialog).getByText("***.982.247-**")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Mostrar/ }));
    expect(within(dialog).getByText("529.982.247-25")).toBeInTheDocument();

    expect(within(dialog).getByText("Falhou")).toBeInTheDocument();
    expect(within(dialog).getByText(/SMTP desativado/)).toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: /Reenviar/ })).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: /Reenviar/ }));
    await waitFor(() => expect(captacaoService.resendEmail).toHaveBeenCalledWith(900));
  });

  it("registra presença e cancela com confirmação", async () => {
    vi.mocked(captacaoService.setAttendance).mockResolvedValue({ id: 55, status: "COMPARECEU" });
    vi.mocked(captacaoService.cancelAppointment).mockResolvedValue({ id: 55, status: "CANCELADO", alreadyCancelled: false });
    const dialog = await openDetail(detail);
    fireEvent.click(within(dialog).getByRole("button", { name: /Compareceu/ }));
    await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(55, "COMPARECEU"));
    fireEvent.click(await screen.findByRole("button", { name: "Entendido" }));

    fireEvent.click(await screen.findByRole("button", { name: /Cancelar agendamento/ }));
    expect(await screen.findByText(/receberá um e-mail de cancelamento/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sim, cancelar" }));
    await waitFor(() => expect(captacaoService.cancelAppointment).toHaveBeenCalledWith(55));
  });

  it("Compareceu com senha emitida abre o modal da senha", async () => {
    vi.mocked(captacaoService.setAttendance).mockResolvedValue({
      id: 55, status: "COMPARECEU", ticket: { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação" },
    });
    const dialog = await openDetail(detail);
    fireEvent.click(within(dialog).getByRole("button", { name: /Compareceu/ }));
    const ticketDialog = await screen.findByRole("dialog", { name: /Senha gerada/ });
    expect(within(ticketDialog).getByLabelText("Senha D007P")).toBeInTheDocument();
    expect(within(ticketDialog).getByText("Maria Silva")).toBeInTheDocument();
    expect(screen.queryByText(/Presença registrada/)).not.toBeInTheDocument();
  });

  it("agendado futuro: anonimizar fica desabilitado com a explicação (o back daria CANCEL_FIRST)", async () => {
    const dialog = await openDetail(detail);
    const anon = within(dialog).getByRole("button", { name: /Anonimizar/ });
    expect(anon).toBeDisabled();
    expect(anon).toHaveAccessibleDescription(/Cancele o agendamento antes de anonimizar/);
  });

  it("agendado que já passou pode ser anonimizado", async () => {
    vi.mocked(captacaoService.anonymizeAppointment).mockResolvedValue({ id: 55, anonymized: true, alreadyAnonymized: false });
    const past = { ...detail, slotStart: "2026-10-30T11:00:00.000Z" };
    const dialog = await openDetail(past, { ...item, slotStart: past.slotStart });
    fireEvent.click(within(dialog).getByRole("button", { name: /Anonimizar/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, anonimizar" }));
    await waitFor(() => expect(captacaoService.anonymizeAppointment).toHaveBeenCalledWith(55));
  });

  it("pendente: explica o prazo, sem presença, cancela sem e-mail e não anonimiza dentro do prazo", async () => {
    vi.mocked(captacaoService.cancelAppointment).mockResolvedValue({ id: 55, status: "CANCELADO", alreadyCancelled: false });
    const dialog = await openDetail(pending, { ...item, status: "PENDENTE_CONFIRMACAO", confirmExpiresAt: pending.confirmExpiresAt });
    expect(within(dialog).getByRole("note")).toHaveTextContent(/ainda não confirmou pelo link do e-mail/);
    expect(within(dialog).getByText(/Pedido de confirmação/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Compareceu/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Faltou/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Anonimizar/ })).toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar pedido" }));
    expect(await screen.findByText(/nenhum e-mail será enviado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sim, cancelar" }));
    await waitFor(() => expect(captacaoService.cancelAppointment).toHaveBeenCalledWith(55));
  });

  it("expirado: sem presença nem cancelamento; anonimizar liberado", async () => {
    const expired = { ...pending, status: "EXPIRADO" as const, confirmExpiresAt: "2026-11-01T11:30:00.000Z" };
    const dialog = await openDetail(expired, { ...item, status: "EXPIRADO" });
    expect(within(dialog).getByRole("note")).toHaveTextContent(/prazo de confirmação venceu/);
    expect(within(dialog).queryByRole("button", { name: /Compareceu/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Cancelar/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Anonimizar/ })).toBeEnabled();
  });

  it("mostra os consentimentos de saúde e do responsável com os comprovantes (sha256)", async () => {
    const d = {
      ...detail,
      healthConsentAt: "2026-10-29T10:00:00.000Z", healthConsentSha256: "b".repeat(64),
      guardianConsentAt: "2026-10-29T10:00:00.000Z", guardianConsentSha256: "c".repeat(64),
    };
    const dialog = await openDetail(d);
    const consent = within(dialog).getByRole("region", { name: "Consentimentos" });
    expect(within(consent).getByText(/versão 1 · aceito em/)).toBeInTheDocument();
    expect(within(consent).getAllByText(/aceito em/)).toHaveLength(3);
    expect(within(consent).getByText("Comprovantes (sha256 do texto aceito)")).toBeInTheDocument();
    expect(within(consent).getByText("c".repeat(64))).toBeInTheDocument();
  });

  it("sem consentimentos opcionais, indica que não se aplicam", async () => {
    const dialog = await openDetail(detail);
    expect(within(dialog).getByText(/Não se aplica \(sem questionário\)/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Não se aplica \(doador maior de idade\)/)).toBeInTheDocument();
  });

  it("mesma rede: alerta e cancelamento em lote com confirmação", async () => {
    vi.mocked(captacaoService.cancelSameIp).mockResolvedValue({ cancelled: 4, ids: [55, 60, 61, 62] });
    const dialog = await openDetail({ ...detail, sameIpActive: 3 });
    expect(within(dialog).getByText(/vieram da mesma rede/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /Cancelar todos da mesma rede/ }));
    expect(await screen.findByText(/3 outro\(s\) e este/)).toBeInTheDocument();
    expect(captacaoService.cancelSameIp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sim, cancelar todos" }));
    await waitFor(() => expect(captacaoService.cancelSameIp).toHaveBeenCalledWith(55));
    expect(await screen.findByText("4 agendamento(s) cancelado(s).")).toBeInTheDocument();
  });

  it("sem outros da mesma rede, não oferece o cancelamento em lote", async () => {
    const dialog = await openDetail(detail);
    expect(within(dialog).queryByRole("button", { name: /mesma rede/ })).not.toBeInTheDocument();
  });
});
