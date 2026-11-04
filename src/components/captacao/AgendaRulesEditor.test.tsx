import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { replaceRegras: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaRulesEditor } from "./AgendaRulesEditor";
import { makeAgenda } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const regra = (startTime: string, endTime: string, weekday = 1) =>
  ({ id: Math.random(), kind: "WEEKLY" as const, weekday, date: null, startTime, endTime, slotIntervalMinutes: null, slotCapacity: null, dailyCapacity: null });

describe("AgendaRulesEditor", () => {
  it("mostra estado vazio e adiciona janelas em vários dias de uma vez", () => {
    render(<AgendaRulesEditor agenda={makeAgenda()} onSaved={vi.fn()} />);
    expect(screen.getByText(/Nenhuma janela cadastrada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Adicionar aos dias/ }));
    // Seg–Sex marcados por padrão => 5 janelas.
    expect(screen.getAllByRole("button", { name: /^Remover janela/ })).toHaveLength(5);
  });

  it("avisa sobreposição no mesmo dia e bloqueia o salvamento", () => {
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00"), regra("11:00", "14:00")] })} onSaved={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/sobrepostas/);
    expect(screen.getAllByText(/Sobrepõe outra janela/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeDisabled();

    fireEvent.change(screen.getAllByLabelText("Início")[2], { target: { value: "12:00" } });
    expect(screen.queryByText(/Sobrepõe outra janela/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeEnabled();
  });

  it("valida fim antes do início no próprio campo", () => {
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("10:00", "09:00")] })} onSaved={vi.fn()} />);
    expect(screen.getByText("O fim deve ser depois do início")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Fim")[1]).toHaveAttribute("aria-invalid", "true");
  });

  it("salva o conjunto inteiro com sobrescritas vazias como null e notifica onSaved", async () => {
    const updated = makeAgenda({ regras: [{ ...regra("08:00", "12:00", 3), slotCapacity: 4 }] });
    vi.mocked(captacaoService.replaceRegras).mockResolvedValue(updated);
    const onSaved = vi.fn();
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00")] })} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: "Quarta-feira", pressed: false }));
    fireEvent.change(screen.getByLabelText("Vagas/horário"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(captacaoService.replaceRegras).toHaveBeenCalledWith(7, [
      { kind: "WEEKLY", weekday: 3, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: null, slotCapacity: 4, dailyCapacity: null },
    ]);
    expect(await screen.findByText("Horários salvos")).toBeInTheDocument();
  });

  it("exibe o erro por campo devolvido pelo back", async () => {
    vi.mocked(captacaoService.replaceRegras).mockRejectedValue(
      new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { "regras.0.slotIntervalMinutes": "Intervalo recusado pelo servidor" }),
    );
    render(<AgendaRulesEditor agenda={makeAgenda({ regras: [regra("08:00", "12:00")] })} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Salvar horários/ }));
    expect(await screen.findByText("Intervalo recusado pelo servidor")).toBeInTheDocument();
  });
});
