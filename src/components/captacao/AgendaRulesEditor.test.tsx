import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { replaceRegras: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaRulesEditor } from "./AgendaRulesEditor";
import { makeAgenda } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const regra = (startTime: string, endTime: string, weekday = 1, p: Record<string, unknown> = {}) =>
  ({ id: Math.random(), kind: "WEEKLY" as const, weekday, date: null, startTime, endTime, slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null, ...p });

// hidden: true porque o aviso de "Horários salvos" (modal) esconde o resto da página dos leitores de tela.
const group = (n: number) => screen.getByRole("group", { name: `Dias da janela ${n}`, hidden: true });
const pressed = (n: number) =>
  within(group(n)).getAllByRole("button", { hidden: true }).filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.getAttribute("aria-label"));

describe("AgendaRulesEditor", () => {
  it("mostra estado vazio e adiciona uma única janela semanal para vários dias (Seg–Sex, intervalo 15)", () => {
    render(<AgendaRulesEditor agenda={makeAgenda()} onSaved={vi.fn()} />);
    expect(screen.getByText(/Nenhuma janela cadastrada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Janela semanal/ }));
    expect(screen.getAllByRole("button", { name: /^Remover janela/ })).toHaveLength(1);
    expect(pressed(1)).toEqual(["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira"]);
    expect(screen.getByLabelText("Intervalo (min)")).toHaveValue("15");
  });

  it("carrega regras iguais de dias diferentes como UMA janela com vários dias", () => {
    const regras = [regra("08:00", "12:00", 1), regra("08:00", "12:00", 3), regra("08:00", "12:00", 5), regra("14:00", "18:00", 2, { slotIntervalMinutes: 30 })];
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: /^Remover janela/ })).toHaveLength(2);
    expect(pressed(1)).toEqual(["Segunda-feira", "Quarta-feira", "Sexta-feira"]);
    expect(pressed(2)).toEqual(["Terça-feira"]);
    expect(screen.getAllByLabelText("Intervalo (min)").map((i) => (i as HTMLInputElement).value)).toEqual(["15", "30"]);
  });

  it("salva expandindo a janela em 1 regra por dia, cada uma com o intervalo da janela", async () => {
    const updated = makeAgenda({ regras: [regra("08:00", "12:00", 1, { slotIntervalMinutes: 20 }), regra("08:00", "12:00", 3, { slotIntervalMinutes: 20 })] });
    vi.mocked(captacaoService.replaceRegras).mockResolvedValue(updated);
    const onSaved = vi.fn();
    render(<AgendaRulesEditor agenda={makeAgenda()} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: /Janela semanal/ }));
    for (const dia of ["Terça-feira", "Quinta-feira", "Sexta-feira"]) fireEvent.click(within(group(1)).getByRole("button", { name: dia }));
    fireEvent.change(screen.getByLabelText("Intervalo (min)"), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText("Vagas/horário"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(captacaoService.replaceRegras).toHaveBeenCalledWith(7, [1, 3].map((weekday) => (
      { kind: "WEEKLY", weekday, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 20, slotCapacity: 4, dailyCapacity: null }
    )));
    expect(await screen.findByText("Horários salvos")).toBeInTheDocument();
    // Depois de salvar, as duas regras do back voltam agrupadas numa janela só.
    expect(screen.getAllByRole("button", { name: /^Remover janela/, hidden: true })).toHaveLength(1);
    expect(pressed(1)).toEqual(["Segunda-feira", "Quarta-feira"]);
  });

  it("dia com horário diferente = outra janela com só aquele dia; o conjunto salvo mantém as duas", async () => {
    vi.mocked(captacaoService.replaceRegras).mockResolvedValue(makeAgenda());
    const regras = [regra("08:00", "12:00", 1), regra("08:00", "12:00", 2)];
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Janela semanal/ }));
    // Nova janela: só terça (2), fora do horário da outra => precisa tirar Seg–Sex e marcar a terça, em horário que não colida.
    for (const dia of ["Segunda-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira"]) fireEvent.click(within(group(2)).getByRole("button", { name: dia }));
    expect(pressed(2)).toEqual(["Terça-feira"]);
    fireEvent.change(screen.getAllByLabelText("Início")[1], { target: { value: "14:00" } });
    fireEvent.change(screen.getAllByLabelText("Fim")[1], { target: { value: "18:00" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    await waitFor(() => expect(captacaoService.replaceRegras).toHaveBeenCalledTimes(1));
    expect(vi.mocked(captacaoService.replaceRegras).mock.calls[0][1]).toEqual([
      { kind: "WEEKLY", weekday: 1, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null },
      { kind: "WEEKLY", weekday: 2, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null },
      { kind: "WEEKLY", weekday: 2, startTime: "14:00", endTime: "18:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null },
    ]);
  });

  it("data específica vira uma regra DATE com o intervalo", async () => {
    vi.mocked(captacaoService.replaceRegras).mockResolvedValue(makeAgenda());
    render(<AgendaRulesEditor agenda={makeAgenda()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Data específica/ }));
    fireEvent.change(screen.getByLabelText("Data da janela 1"), { target: { value: "2026-11-02" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    await waitFor(() => expect(captacaoService.replaceRegras).toHaveBeenCalledWith(7, [
      { kind: "DATE", date: "2026-11-02", startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null },
    ]));
  });

  it("avisa sobreposição por dia entre janelas de vários dias e bloqueia o salvamento", () => {
    const regras = [regra("08:00", "12:00", 1), regra("08:00", "12:00", 3), regra("11:00", "14:00", 3, { slotIntervalMinutes: 30 })];
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/sobrepostas/);
    expect(screen.getAllByText(/Sobrepõe outra janela/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeDisabled();

    // Tirar a quarta de uma das janelas resolve (as duas deixam de dividir um dia).
    fireEvent.click(within(group(2)).getByRole("button", { name: "Quarta-feira" }));
    expect(screen.getByText("Marque ao menos um dia")).toBeInTheDocument();
    fireEvent.click(within(group(2)).getByRole("button", { name: "Quinta-feira" }));
    expect(screen.queryByText(/Sobrepõe outra janela/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeEnabled();
  });

  it("janelas em dias diferentes, mesmo no mesmo horário, não colidem", () => {
    const regras = [regra("08:00", "12:00", 1), regra("09:00", "10:00", 2, { slotIntervalMinutes: 30 })];
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    expect(screen.queryByText(/Sobrepõe outra janela/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeEnabled();
  });

  it("janela sem nenhum dia marcado é inválida e não salva", () => {
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00", 1)] })} onSaved={vi.fn()} />);
    fireEvent.click(within(group(1)).getByRole("button", { name: "Segunda-feira" }));
    expect(screen.getByText("Marque ao menos um dia")).toBeInTheDocument();
    expect(group(1)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeDisabled();
  });

  it("intervalo é obrigatório na janela (vazio e fora de 5..720 bloqueiam)", () => {
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00", 1)] })} onSaved={vi.fn()} />);
    const interval = screen.getByLabelText("Intervalo (min)");
    fireEvent.change(interval, { target: { value: "" } });
    expect(screen.getByText("Informe o intervalo")).toBeInTheDocument();
    expect(interval).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeDisabled();
    fireEvent.change(interval, { target: { value: "721" } });
    expect(screen.getByText("Entre 5 e 720")).toBeInTheDocument();
    fireEvent.change(interval, { target: { value: "5" } });
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeEnabled();
  });

  it("valida fim antes do início no próprio campo", () => {
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("10:00", "09:00")] })} onSaved={vi.fn()} />);
    expect(screen.getByText("O fim deve ser depois do início")).toBeInTheDocument();
    expect(screen.getByLabelText("Fim")).toHaveAttribute("aria-invalid", "true");
  });

  it("limita o total de regras expandidas (uma por dia) ao máximo do back", () => {
    const regras = Array.from({ length: 100 }, (_, i) => regra("08:00", "09:00", i % 7, { kind: "DATE", weekday: null, date: `2026-12-${String((i % 28) + 1).padStart(2, "0")}`, slotIntervalMinutes: 5 + i }));
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Janela semanal/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Data específica/ })).toBeDisabled();
  });

  it("bloqueia salvar quando a expansão passa de 100 regras", () => {
    // 20 janelas semanais x 7 dias = 140 regras; datas distintas por intervalo diferente evitam o agrupamento.
    const regras = Array.from({ length: 20 }, (_, w) => Array.from({ length: 7 }, (_, d) =>
      regra(`${String(w).padStart(2, "0")}:00`, `${String(w).padStart(2, "0")}:30`, d))).flat();
    render(<AgendaRulesEditor agenda={makeAgenda({ regras })} onSaved={vi.fn()} />);
    expect(screen.getByText(/geram 140 regras/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeDisabled();
  });

  it("exibe os erros do back (por índice da regra expandida) no resumo", async () => {
    vi.mocked(captacaoService.replaceRegras).mockRejectedValue(
      new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { "regras.0.slotIntervalMinutes": "Intervalo recusado pelo servidor" }),
    );
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00")] })} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    expect((await screen.findAllByText("Intervalo recusado pelo servidor")).length).toBeGreaterThan(0);
  });

  it("remover a janela tira todos os dias dela de uma vez", async () => {
    vi.mocked(captacaoService.replaceRegras).mockResolvedValue(makeAgenda());
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00", 1), regra("08:00", "12:00", 2)] })} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Remover janela 1 \(semanal de Segunda-feira, Terça-feira\)/ }));
    expect(screen.getByText(/Nenhuma janela cadastrada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    await waitFor(() => expect(captacaoService.replaceRegras).toHaveBeenCalledWith(7, []));
  });
});
