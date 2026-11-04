import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { preview: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { AgendaPreview } from "./AgendaPreview";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const slot = (time: string, remaining: number) => ({
  date: "2026-11-02", time, start: `2026-11-02T${time}:00-03:00`, end: `2026-11-02T${time}:15-03:00`, capacity: 2, booked: 2 - remaining, remaining,
});

describe("AgendaPreview", () => {
  it("mostra os dias com horários, vagas livres e esgotados", async () => {
    vi.mocked(captacaoService.preview).mockResolvedValue({
      timezone: "America/Sao_Paulo", from: "2026-11-01", to: "2026-11-14",
      days: [
        { date: "2026-11-01", dailyCapacity: null, dailyBooked: 0, slots: [] },
        { date: "2026-11-02", dailyCapacity: 10, dailyBooked: 2, slots: [slot("08:00", 2), slot("08:15", 0)] },
      ],
    });
    render(<AgendaPreview agendaId={7} />);
    const day = await screen.findByRole("region", { name: "Seg 02/11/2026" });
    expect(day).toHaveTextContent("2 horário(s) · 2 de 4 vaga(s) livre(s) · limite diário 2/10");
    expect(screen.getByText("esgotado", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/1 dia\(s\) com horários/)).toBeInTheDocument();
    expect(captacaoService.preview).toHaveBeenCalledWith(7, {});
  });

  it("estado vazio orienta a revisar a configuração; período inválido bloqueia a busca", async () => {
    vi.mocked(captacaoService.preview).mockResolvedValue({ timezone: "America/Sao_Paulo", from: "2026-11-01", to: "2026-11-14", days: [] });
    render(<AgendaPreview agendaId={7} />);
    expect(await screen.findByText(/Nenhum horário disponível no período/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-11-10" } });
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-11-01" } });
    expect(screen.getByRole("button", { name: /Atualizar/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-11-20" } });
    fireEvent.click(screen.getByRole("button", { name: /Atualizar/ }));
    await waitFor(() => expect(captacaoService.preview).toHaveBeenLastCalledWith(7, { from: "2026-11-10", to: "2026-11-20" }));
  });

  it("erro com tentar novamente", async () => {
    vi.mocked(captacaoService.preview).mockRejectedValueOnce(new Error("Intervalo máximo de 62 dias")).mockResolvedValue({
      timezone: "America/Sao_Paulo", from: "2026-11-01", to: "2026-11-14", days: [],
    });
    render(<AgendaPreview agendaId={7} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Intervalo máximo de 62 dias");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByText(/Nenhum horário disponível/)).toBeInTheDocument();
  });
});
