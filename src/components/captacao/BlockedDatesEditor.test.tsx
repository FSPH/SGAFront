import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { makeAgenda } from "./testFixtures";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { replaceBloqueios: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { BlockedDatesEditor } from "./BlockedDatesEditor";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("BlockedDatesEditor", () => {
  it("vazio, adiciona bloqueio de dia inteiro e salva com horários nulos", async () => {
    const updated = makeAgenda({ bloqueios: [{ id: 1, date: "2026-12-25", startTime: null, endTime: null, reason: "Natal" }] });
    vi.mocked(captacaoService.replaceBloqueios).mockResolvedValue(updated);
    const onSaved = vi.fn();
    render(<BlockedDatesEditor agenda={makeAgenda()} onSaved={onSaved} />);
    expect(screen.getByText("Nenhuma data bloqueada.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Adicionar bloqueio/ }));
    expect(screen.getByRole("button", { name: /Salvar bloqueios/ })).toBeDisabled(); // data obrigatória
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-12-25" } });
    fireEvent.change(screen.getByLabelText("Motivo (interno)"), { target: { value: " Natal " } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar bloqueios/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(captacaoService.replaceBloqueios).toHaveBeenCalledWith(7, [{ date: "2026-12-25", startTime: null, endTime: null, reason: "Natal" }]);
  });

  it("período 'de … até …' é enviado como um bloqueio por dia e volta agrupado (DDSGA-30)", async () => {
    const dia = (date: string) => ({ date, startTime: null, endTime: null, reason: "Recesso" });
    const updated = makeAgenda({ bloqueios: [dia("2026-12-24"), dia("2026-12-25"), dia("2026-12-26")] });
    vi.mocked(captacaoService.replaceBloqueios).mockResolvedValue(updated);
    render(<BlockedDatesEditor agenda={makeAgenda()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Adicionar bloqueio/ }));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-12-24" } });
    fireEvent.change(screen.getByLabelText("Motivo (interno)"), { target: { value: "Recesso" } });
    fireEvent.change(screen.getByLabelText("Até (opcional)"), { target: { value: "2026-12-26" } });
    expect(screen.getByText("3 dias")).toBeInTheDocument();
    expect(screen.getByLabelText("De")).toHaveValue("2026-12-24"); // o rótulo muda quando há intervalo
    fireEvent.click(screen.getByRole("button", { name: /Salvar bloqueios/ }));
    await waitFor(() => expect(captacaoService.replaceBloqueios).toHaveBeenCalled());
    expect(captacaoService.replaceBloqueios).toHaveBeenCalledWith(7, [
      { date: "2026-12-24", startTime: null, endTime: null, reason: "Recesso" },
      { date: "2026-12-25", startTime: null, endTime: null, reason: "Recesso" },
      { date: "2026-12-26", startTime: null, endTime: null, reason: "Recesso" },
    ]);
    // depois de salvar, os 3 dias consecutivos reaparecem como uma única linha de intervalo
    // (o modal de sucesso marca o fundo como aria-hidden, por isso `hidden: true`)
    await waitFor(() => expect(screen.getAllByRole("listitem", { hidden: true })).toHaveLength(1));
    expect(screen.getByLabelText("Até (opcional)")).toHaveValue("2026-12-26");
  });

  it("data final anterior à inicial bloqueia o salvamento com mensagem", () => {
    render(<BlockedDatesEditor agenda={makeAgenda()} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Adicionar bloqueio/ }));
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-12-26" } });
    fireEvent.change(screen.getByLabelText("Até (opcional)"), { target: { value: "2026-12-24" } });
    expect(screen.getByText("A data final deve ser igual ou depois da inicial")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar bloqueios/ })).toBeDisabled();
  });

  it("bloqueio parcial exige início/fim válidos e mostra erro do back", async () => {
    vi.mocked(captacaoService.replaceBloqueios).mockRejectedValue(
      new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { "bloqueios.0.date": "Data recusada" }),
    );
    render(<BlockedDatesEditor agenda={makeAgenda({ bloqueios: [{ date: "2026-12-24", startTime: null, endTime: null, reason: null }] })} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Dia inteiro" }));
    fireEvent.change(screen.getByLabelText("Fim"), { target: { value: "07:00" } });
    expect(screen.getByText("O fim deve ser depois do início")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Salvar bloqueios/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Fim"), { target: { value: "13:00" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar bloqueios/ }));
    expect(await screen.findByText("Data recusada")).toBeInTheDocument();
    expect(captacaoService.replaceBloqueios).toHaveBeenCalledWith(7, [{ date: "2026-12-24", startTime: "08:00", endTime: "13:00", reason: null }]);
  });
});
