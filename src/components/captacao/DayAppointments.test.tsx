import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/utils/thermalTicket", async (orig) => ({
  ...(await orig<typeof import("@/utils/thermalTicket")>()),
  printThermalHTML: vi.fn(),
}));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: { listDayAppointments: vi.fn(), searchDayAppointments: vi.fn(), setAttendance: vi.fn(), getAppointment: vi.fn(), getCalendarSummary: vi.fn(), listCalendarItems: vi.fn() },
}));

import { printThermalHTML } from "@/utils/thermalTicket";
import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { DayAppointments } from "./DayAppointments";
import { units } from "./testFixtures";
import type { AdminDayAppointmentItem } from "@/shared/captacao";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-03T15:00:00Z") }); });
afterEach(() => { vi.useRealTimers(); cleanup(); vi.resetAllMocks(); localStorage.clear(); });

const item = (p: Partial<AdminDayAppointmentItem> = {}): AdminDayAppointmentItem => ({
  id: 1, agendaId: 7, slotStart: "2026-11-03T12:30:00.000Z", slotDate: "2026-11-03", status: "AGENDADO", donorName: "Maria Souza",
  donorCpf: "***.456.789-**", createdAt: "2026-11-01T10:00:00Z", confirmExpiresAt: null,
  confirmedAt: null, cancelledAt: null, anonymized: false, agendaName: "Doação Centro", agendaTimezone: "America/Sao_Paulo", unitId: 1, serviceId: 10, ...p,
});
const page = (items: AdminDayAppointmentItem[]) => ({ items, total: items.length, page: 1, limit: 20 });

describe("DayAppointments", () => {
  it("carrega o dia de hoje (fuso de São Paulo) ordenado, com CPF mascarado e horário", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item(), item({ id: 2, donorName: "João", status: "PENDENTE_CONFIRMACAO" })]));
    render(<DayAppointments units={units} canManage />);
    const list = await screen.findByRole("list", { name: "Agendados do dia" });
    expect(captacaoService.listDayAppointments).toHaveBeenCalledWith({ date: "2026-11-03", unitId: undefined, status: undefined, page: 1, limit: 20 });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("09:30")).toBeInTheDocument();
    expect(within(rows[0]).getByText("***.456.789-**")).toBeInTheDocument();
    expect(within(rows[0]).getByText(/Doação Centro · Hemocentro/)).toBeInTheDocument();
  });

  it("faz check-in em AGENDADO (COMPARECEU) e recarrega", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.setAttendance).mockResolvedValue({ id: 1, status: "COMPARECEU" });
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: "Fazer check-in de Maria Souza" }));
    await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(1, "COMPARECEU"));
    expect(await screen.findByText("Check-in feito")).toBeInTheDocument();
    expect(captacaoService.listDayAppointments).toHaveBeenCalledTimes(2);
  });

  it("check-in com senha abre o modal da senha (sem o alerta simples) e fechar mantém a lista", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.setAttendance).mockResolvedValue({
      id: 1, status: "COMPARECEU", ticket: { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação" },
    });
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: "Fazer check-in de Maria Souza" }));
    const dialog = await screen.findByRole("dialog", { name: /Senha gerada/ });
    expect(within(dialog).getByLabelText("Senha D007P")).toBeInTheDocument();
    expect(within(dialog).getByText("Maria Souza")).toBeInTheDocument();
    expect(screen.queryByText("Check-in feito")).not.toBeInTheDocument();
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenCalledTimes(2));
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Senha gerada/ })).not.toBeInTheDocument());
  });

  it("check-in com serviço da agenda indisponível (409) mostra mensagem clara e não abre o modal", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.setAttendance).mockRejectedValue(new ApiError("x", 409, "TICKET_SERVICE_UNAVAILABLE"));
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: "Fazer check-in de Maria Souza" }));
    expect(await screen.findByText(/serviço desta agenda está inativo ou não existe/)).toBeInTheDocument();
    expect(screen.getByText(/gestão para verificar o serviço/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /Senha gerada/ })).not.toBeInTheDocument();
  });

  it("registra falta e informa erro do back", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.setAttendance).mockRejectedValue(new ApiError("Transição inválida", 409, "INVALID_TRANSITION"));
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: "Registrar falta de Maria Souza" }));
    await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(1, "FALTOU"));
    expect(await screen.findByText(/não aceita essa ação agora/)).toBeInTheDocument();
  });

  it("PENDENTE_CONFIRMACAO só exibe, sem check-in, com aviso", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item({ status: "PENDENTE_CONFIRMACAO" })]));
    render(<DayAppointments units={units} canManage />);
    expect(await screen.findByText(/check-in indisponível/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Fazer check-in/ })).not.toBeInTheDocument();
  });

  it.each(["COMPARECEU", "FALTOU", "CANCELADO", "EXPIRADO", "PENDENTE_CONFIRMACAO"] as const)(
    "check-in e falta só existem em AGENDADO: %s não oferece as ações",
    async (status) => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item({ status })]));
      render(<DayAppointments units={units} canManage />);
      await screen.findByRole("list", { name: "Agendados do dia" });
      expect(screen.queryByRole("button", { name: /Fazer check-in/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Registrar falta/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Detalhes do agendamento/ })).toBeInTheDocument();
    },
  );

  it("AGENDADO anonimizado não oferece check-in", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(
      page([item({ anonymized: true, donorName: null, donorCpf: null })]),
    );
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    expect(screen.queryByRole("button", { name: /Fazer check-in/ })).not.toBeInTheDocument();
  });

  it("sem busca nunca chama o POST; com busca nunca chama o GET com o termo (termo não vai à URL)", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.searchDayAppointments).mockResolvedValue(page([item()]));
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    expect(captacaoService.searchDayAppointments).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Nome, CPF ou e-mail"), { target: { value: "123.456.789-09" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(captacaoService.searchDayAppointments).toHaveBeenCalledWith("123.456.789-09", expect.any(Object)));
    for (const [filters] of vi.mocked(captacaoService.listDayAppointments).mock.calls) {
      expect(JSON.stringify(filters)).not.toContain("123.456");
      expect(filters).not.toHaveProperty("q");
    }
  });

  it("busca por nome/CPF usa o POST (termo no corpo) e limpa a busca", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.searchDayAppointments).mockResolvedValue(page([item({ donorName: "Ana" })]));
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    fireEvent.change(screen.getByLabelText("Nome, CPF ou e-mail"), { target: { value: " ana " } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(captacaoService.searchDayAppointments).toHaveBeenCalledWith("ana", expect.objectContaining({ date: "2026-11-03" })));
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenCalledTimes(2));
  });

  it("filtra por unidade, data e situação e volta à página 1", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 2, page: 1 })));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-11-04" } });
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2026-11-04" })));
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "FALTOU" } });
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ status: "FALTOU" })));
  });

  it("pagina, mostra vazio e erro com tentar novamente", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce({ items: [item()], total: 25, page: 1, limit: 20 });
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    expect(screen.getByText(/25 agendamento\(s\) · página 1 de 2/)).toBeInTheDocument();
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce({ items: [], total: 25, page: 2, limit: 20 });
    fireEvent.click(screen.getByRole("button", { name: /Próxima/ }));
    expect(await screen.findByText(/Nenhum agendamento/)).toBeInTheDocument();

    vi.mocked(captacaoService.listDayAppointments).mockRejectedValueOnce(new ApiError("Acesso negado", 403));
    fireEvent.click(screen.getByRole("button", { name: /Atualizar/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Acesso negado");
  });

  it("abre o detalhe do agendamento", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.getAppointment).mockReturnValue(new Promise(() => {}));
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: /Detalhes do agendamento das 09:30/ }));
    expect(await screen.findByRole("dialog", { name: "Agendamento" })).toBeInTheDocument();
    expect(captacaoService.getAppointment).toHaveBeenCalledWith(1);
  });

  it("mostra o horário no fuso da agenda do item e não exibe e-mail/telefone", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item({ agendaTimezone: "America/Manaus" })]));
    render(<DayAppointments units={units} canManage />);
    const row = within(await screen.findByRole("list", { name: "Agendados do dia" })).getByRole("listitem");
    expect(within(row).getByText("08:30")).toBeInTheDocument();
    expect(row.textContent).not.toMatch(/@/);
  });

  it("apagar a data volta para hoje", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    render(<DayAppointments units={units} canManage />);
    await screen.findByRole("list", { name: "Agendados do dia" });
    expect(screen.getByLabelText("Data")).toBeRequired();
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-11-05" } });
    await waitFor(() => expect(screen.getByLabelText("Data")).toHaveValue("2026-11-05"));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "" } });
    await waitFor(() => expect(screen.getByLabelText("Data")).toHaveValue("2026-11-03"));
  });

  it("mostra contadores por situação e estado vazio específico de hoje", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce(page([
      item(), item({ id: 2 }), item({ id: 3, status: "COMPARECEU" }), item({ id: 4, status: "PENDENTE_CONFIRMACAO" }),
    ]));
    render(<DayAppointments units={units} canManage />);
    const counters = await screen.findByRole("group", { name: "Resumo por situação" }).catch(() => screen.getByLabelText("Resumo por situação"));
    expect(counters).toHaveTextContent(/Agendados2/);
    expect(counters).toHaveTextContent(/Compareceram1/);
    expect(counters).toHaveTextContent(/Pendentes de confirmação1/);

    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce(page([]));
    fireEvent.click(screen.getByRole("button", { name: /Atualizar/ }));
    expect(await screen.findByText("Nenhum agendamento hoje.")).toBeInTheDocument();
  });

  it("clicar num quadro de resumo filtra pela situação, mantém as contagens e clicar de novo limpa", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce(page([
      item(), item({ id: 2 }), item({ id: 3, status: "COMPARECEU" }),
    ]));
    render(<DayAppointments units={units} canManage />);
    const counters = await screen.findByLabelText("Resumo por situação");
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce(page([item({ id: 3, status: "COMPARECEU" })]));
    fireEvent.click(within(counters).getByRole("button", { name: /Compareceram/ }));
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ status: "COMPARECEU" })));
    expect(within(counters).getByRole("button", { name: /Compareceram/ })).toHaveAttribute("aria-pressed", "true");
    // com filtro ativo os outros quadros mantêm a contagem da última carga sem filtro
    expect(counters).toHaveTextContent(/Agendados2/);
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValueOnce(page([item(), item({ id: 2 }), item({ id: 3, status: "COMPARECEU" })]));
    fireEvent.click(within(counters).getByRole("button", { name: /Compareceram/ }));
    await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined })));
  });

  it("check-in fora do dia mostra mensagem clara (OUTSIDE_ATTENDANCE_DAY)", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
    vi.mocked(captacaoService.setAttendance).mockRejectedValue(new ApiError("x", 409, "OUTSIDE_ATTENDANCE_DAY"));
    render(<DayAppointments units={units} canManage />);
    fireEvent.click(await screen.findByRole("button", { name: "Fazer check-in de Maria Souza" }));
    expect(await screen.findByText(/só pode ser feito no dia do agendamento/)).toBeInTheDocument();
  });

  it("lista fora de hoje no atendimento mostra ATTENDANCE_DAY_ONLY de forma clara", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockRejectedValue(new ApiError("x", 403, "ATTENDANCE_DAY_ONLY"));
    render(<DayAppointments units={units} canManage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/só enxerga os agendamentos de hoje/);
  });

  describe("nível atendimento", () => {
    it("sem seletor de data (Hoje) e sem Detalhes; check-in e Faltou em AGENDADO; marcados não têm ação; a data não vai na consulta", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
      vi.mocked(captacaoService.setAttendance).mockResolvedValue({ id: 1, status: "COMPARECEU" });
      render(<DayAppointments units={units} canManage={false} />);
      await screen.findByRole("list", { name: "Agendados do dia" });
      expect(screen.queryByLabelText("Data")).not.toBeInTheDocument();
      expect(screen.getByText("Hoje")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Registrar falta de Maria Souza" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Detalhes/ })).not.toBeInTheDocument();
      expect(captacaoService.listDayAppointments).toHaveBeenCalledWith(expect.objectContaining({ date: undefined }));
      fireEvent.click(screen.getByRole("button", { name: "Fazer check-in de Maria Souza" }));
      await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(1, "COMPARECEU"));
    });

    it("falta em AGENDADO funciona; COMPARECEU e FALTOU já marcados não oferecem ação (sem reverter)", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([
        item(), item({ id: 2, donorName: "Pedro", status: "COMPARECEU" }), item({ id: 3, donorName: "Rita", status: "FALTOU" }),
      ]));
      vi.mocked(captacaoService.setAttendance).mockResolvedValue({ id: 1, status: "FALTOU" });
      render(<DayAppointments units={units} canManage={false} />);
      const rows = within(await screen.findByRole("list", { name: "Agendados do dia" })).getAllByRole("listitem");
      expect(within(rows[1]).queryByRole("button")).not.toBeInTheDocument();
      expect(within(rows[2]).queryByRole("button")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Registrar falta de Maria Souza" }));
      await waitFor(() => expect(captacaoService.setAttendance).toHaveBeenCalledWith(1, "FALTOU"));
    });
  });

  describe("recursos da Recepção (opt-in)", () => {
    it("sem arrivalWarning não mostra selo (Captação inalterada)", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
      render(<DayAppointments units={units} canManage />);
      await screen.findByRole("list", { name: "Agendados do dia" });
      expect(screen.queryByText(/Chegou/)).not.toBeInTheDocument();
    });

    it("arrivalWarning: selo só para AGENDADO fora da tolerância; horário agendado segue visível; check-in liberado", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([
        item(),
        item({ id: 2, donorName: "Dentro", slotStart: "2026-11-03T14:30:00.000Z" }),
        item({ id: 3, donorName: "Cedo", slotStart: "2026-11-03T17:00:00.000Z" }),
        item({ id: 4, donorName: "Ja veio", status: "COMPARECEU" }),
      ]));
      render(<DayAppointments units={units} canManage={false} arrivalWarning />);
      const rows = within(await screen.findByRole("list", { name: "Agendados do dia" })).getAllByRole("listitem");
      expect(within(rows[0]).getByText("Chegou 2h30 depois do horário")).toBeInTheDocument();
      expect(within(rows[0]).getByText("09:30")).toBeInTheDocument();
      expect(within(rows[0]).getByRole("button", { name: "Fazer check-in de Maria Souza" })).toBeEnabled();
      expect(within(rows[1]).queryByText(/Chegou/)).not.toBeInTheDocument();
      expect(within(rows[2]).getByText("Chegou 2h antes do horário")).toBeInTheDocument();
      expect(within(rows[3]).queryByText(/Chegou/)).not.toBeInTheDocument();
    });

    it("arrivalWarning some ao consultar outra data (gestão)", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
      render(<DayAppointments units={units} canManage arrivalWarning />);
      await screen.findByText("Maria Souza");
      expect(screen.getByText(/Chegou/)).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-11-10" } });
      await waitFor(() => expect(captacaoService.listDayAppointments).toHaveBeenCalledTimes(2));
      await screen.findByText("Maria Souza");
      expect(screen.queryByText(/Chegou/)).not.toBeInTheDocument();
    });

    it("autoPrintTicket imprime a senha do check-in ao abrir o diálogo", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
      vi.mocked(captacaoService.setAttendance).mockResolvedValue({
        id: 1, status: "COMPARECEU", ticket: { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação" },
      });
      vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
      render(<DayAppointments units={units} canManage autoPrintTicket />);
      fireEvent.click(await screen.findByRole("button", { name: "Fazer check-in de Maria Souza" }));
      await screen.findByRole("dialog", { name: /Senha gerada/ });
      await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(1));
      expect(screen.getByRole("button", { name: /Reimprimir/ })).toBeInTheDocument();
    });

    it("autoFocusSearch foca a busca", async () => {
      vi.mocked(captacaoService.listDayAppointments).mockResolvedValue(page([item()]));
      render(<DayAppointments units={units} canManage autoFocusSearch />);
      expect(screen.getByLabelText("Nome, CPF ou e-mail")).toHaveFocus();
    });
  });
});
