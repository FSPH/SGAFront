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
