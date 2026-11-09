import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: {
    listDayAppointments: vi.fn(), searchDayAppointments: vi.fn(), setAttendance: vi.fn(), getAppointment: vi.fn(),
    getCalendarSummary: vi.fn(), listCalendarItems: vi.fn(),
  },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { DayAppointments } from "../DayAppointments";
import { units } from "../testFixtures";
import type { AdminDayAppointmentItem } from "@/shared/captacao";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-03T15:00:00Z") }); });
afterEach(() => { vi.useRealTimers(); cleanup(); vi.resetAllMocks(); localStorage.clear(); });

const item = (p: Partial<AdminDayAppointmentItem> = {}): AdminDayAppointmentItem => ({
  id: 1, agendaId: 7, slotStart: "2026-11-03T12:30:00.000Z", slotDate: "2026-11-03", status: "AGENDADO", donorName: "Maria Souza",
  donorCpf: "***.456.789-**", createdAt: "2026-11-01T10:00:00Z", confirmExpiresAt: null,
  confirmedAt: null, cancelledAt: null, anonymized: false, agendaName: "Doação Centro", agendaTimezone: "America/Sao_Paulo", unitId: 1, serviceId: 10, ...p,
});
const page = (items: AdminDayAppointmentItem[]) => ({ items, total: items.length, page: 1, limit: 20 });
const cal = (items: AdminDayAppointmentItem[], truncated = false) => ({ from: "2026-11-01", to: "2026-11-07", items, truncated });

const openCalendar = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /Calendário/ }));
  return screen.findByRole("region", { name: "Calendário de agendamentos" });
};
const EVENT = "09:30, Maria Souza, Agendado";

describe("DayAppointments: calendário (Dia | Semana | Mês)", () => {
  beforeEach(() => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([]));
    vi.mocked(captacaoService.listCalendarItems).mockResolvedValue(cal([item()]));
    vi.mocked(captacaoService.getCalendarSummary).mockResolvedValue({
      from: "2026-11-01", to: "2026-12-12",
      days: [{ date: "2026-11-10", total: 7, counts: { AGENDADO: 5, COMPARECEU: 2 } }],
    });
  });

  it("começa em Lista; ao abrir o Calendário mostra a semana de hoje, o evento no horário e a linha de agora", async () => {
    render(<DayAppointments units={units} canManage />);
    expect(await screen.findByLabelText("Data")).toBeInTheDocument();
    const region = await openCalendar();
    expect(screen.queryByLabelText("Data")).not.toBeInTheDocument();
    expect(within(region).getByText("1 – 7 nov 2026")).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Semana" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenCalledWith({ from: "2026-11-01", to: "2026-11-07" }));
    expect(await within(region).findByRole("button", { name: EVENT })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: /terça-feira, 3 de novembro de 2026, hoje/ })).toHaveAttribute("aria-current", "date");
    expect(within(region).getByTestId("now-line")).toBeInTheDocument();
  });

  it("navega ‹ ›, volta com Hoje e envia os filtros de unidade e situação", async () => {
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    fireEvent.click(within(region).getByRole("button", { name: "Próxima semana" }));
    expect(within(region).getByText("8 – 14 nov 2026")).toBeInTheDocument();
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenLastCalledWith({ from: "2026-11-08", to: "2026-11-14" }));
    fireEvent.click(within(region).getByRole("button", { name: "Hoje" }));
    expect(within(region).getByText("1 – 7 nov 2026")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "FALTOU" } });
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenLastCalledWith({ from: "2026-11-01", to: "2026-11-07", unitId: 1, status: "FALTOU" }));
  });

  it("Dia: uma coluna com o título 'terça, 3 de novembro'", async () => {
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    fireEvent.click(within(region).getByRole("button", { name: "Dia" }));
    expect(within(region).getByText("terça, 3 de novembro")).toBeInTheDocument();
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenLastCalledWith({ from: "2026-11-03", to: "2026-11-03" }));
    expect(await within(region).findByRole("button", { name: EVENT })).toBeInTheDocument();
  });

  it("Mês usa o resumo (chips por situação) e clicar no dia abre a visão Dia daquele dia", async () => {
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    fireEvent.click(within(region).getByRole("button", { name: "Mês" }));
    expect(within(region).getByText("novembro de 2026")).toBeInTheDocument();
    await waitFor(() => expect(captacaoService.getCalendarSummary).toHaveBeenCalledWith({ from: "2026-11-01", to: "2026-12-12" }));
    const day = await within(region).findByRole("button", { name: /^10 de novembro de 2026\. 5 agendados, 2 compareceram/ });
    expect(within(day).getByText("5 agendados")).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: /^3 de novembro de 2026, hoje/ })).toHaveAttribute("aria-current", "date");

    fireEvent.click(day);
    expect(within(region).getByText("terça, 10 de novembro")).toBeInTheDocument();
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenLastCalledWith({ from: "2026-11-10", to: "2026-11-10" }));
  });

  it("clicar no evento abre o popover com CPF mascarado; check-in abre o modal da senha e recarrega o período", async () => {
    vi.mocked(captacaoService.setAttendance).mockResolvedValue({
      id: 1, status: "COMPARECEU", ticket: { id: 31, ticketNumber: "D007P", isPriority: false, priorityType: null, serviceName: "Doação" },
    });
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    fireEvent.click(await within(region).findByRole("button", { name: EVENT }));
    const pop = await screen.findByRole("dialog", { name: "Agendamento de Maria Souza às 09:30" });
    expect(within(pop).getByText("***.456.789-**")).toBeInTheDocument();
    expect(within(pop).getByText(/Doação Centro · Hemocentro/)).toBeInTheDocument();
    expect(within(pop).getByRole("button", { name: "Registrar falta de Maria Souza" })).toBeInTheDocument();
    expect(within(pop).getByRole("button", { name: /Detalhes do agendamento/ })).toBeInTheDocument();
    fireEvent.click(within(pop).getByRole("button", { name: "Fazer check-in de Maria Souza" }));
    await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(1, "COMPARECEU"));
    expect(await screen.findByRole("dialog", { name: /Senha gerada/ })).toBeInTheDocument();
    await waitFor(() => expect(captacaoService.listCalendarItems).toHaveBeenCalledTimes(2));
  });

  it("agendamento fora de 06–22 amplia a grade", async () => {
    vi.mocked(captacaoService.listCalendarItems).mockResolvedValue(cal([item({ id: 2, slotStart: "2026-11-03T08:00:00.000Z" }), item({ id: 3, slotStart: "2026-11-04T01:30:00.000Z" })]));
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    await within(region).findByRole("button", { name: "05:00, Maria Souza, Agendado" });
    expect(within(region).getByText("05:00", { selector: "span.absolute" })).toBeInTheDocument();
    expect(within(region).getByText("22:00", { selector: "span.absolute" })).toBeInTheDocument();
  });

  it("truncated mostra o aviso para filtrar", async () => {
    vi.mocked(captacaoService.listCalendarItems).mockResolvedValue(cal([item()], true));
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    expect(await within(region).findByText(/filtre por unidade ou situação/)).toBeInTheDocument();
  });

  it("erro permite tentar novamente e, sem agendamentos, mostra o estado vazio", async () => {
    vi.mocked(captacaoService.listCalendarItems).mockRejectedValueOnce(new ApiError("falhou", 500)).mockResolvedValue(cal([]));
    render(<DayAppointments units={units} canManage />);
    const region = await openCalendar();
    fireEvent.click(await within(region).findByRole("button", { name: /Tentar novamente/ }));
    expect(await within(region).findByText("Nenhum agendamento neste período.")).toBeInTheDocument();
    expect(captacaoService.listCalendarItems).toHaveBeenCalledTimes(2);
  });

  it("lembra a escolha Calendário (localStorage) e Lista volta ao campo Data", async () => {
    const first = render(<DayAppointments units={units} canManage />);
    await openCalendar();
    expect(localStorage.getItem("captacao:dayView")).toBe("calendar");
    first.unmount();
    render(<DayAppointments units={units} canManage />);
    expect(await screen.findByRole("region", { name: "Calendário de agendamentos" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Lista/ }));
    expect(screen.getByLabelText("Data")).toBeInTheDocument();
  });

  it("nível Atendimento não tem seletor nem calendário, mesmo com a preferência salva", async () => {
    localStorage.setItem("captacao:dayView", "calendar");
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    render(<DayAppointments units={units} canManage={false} />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    expect(screen.queryByRole("group", { name: "Forma de visualização" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Calendário de agendamentos" })).not.toBeInTheDocument();
    expect(captacaoService.listCalendarItems).not.toHaveBeenCalled();
  });
});
