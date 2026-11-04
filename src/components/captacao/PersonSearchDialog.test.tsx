import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { makeAgenda } from "./testFixtures";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { searchByPerson: vi.fn(), getAppointment: vi.fn() },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import type { PersonSearchItem } from "@/shared/captacao";
import { PersonSearchDialog } from "./PersonSearchDialog";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const row: PersonSearchItem = {
  id: 55, agendaId: 7, slotStart: "2026-11-03T11:00:00.000Z", slotDate: "2026-11-03", status: "AGENDADO",
  donorName: "Maria Silva", donorEmail: "maria@example.com", donorPhone: null, donorCpf: "***.982.247-**",
  createdAt: "2026-10-29T10:00:00.000Z", confirmExpiresAt: null, confirmedAt: null, cancelledAt: null, anonymized: false,
  agenda: { slug: "doacao-centro", name: "Doação Centro" },
};

const renderDialog = (onClose = vi.fn()) => render(<PersonSearchDialog open agendas={[makeAgenda()]} onClose={onClose} />);

describe("PersonSearchDialog", () => {
  it("valida o CPF localmente antes de chamar a API", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("CPF do titular"), { target: { value: "111.111.111-11" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    expect(await screen.findByText("CPF inválido")).toBeInTheDocument();
    expect(screen.getByLabelText("CPF do titular")).toHaveAttribute("aria-invalid", "true");
    expect(captacaoService.searchByPerson).not.toHaveBeenCalled();
  });

  it("busca por CPF (só dígitos, no corpo) e lista os agendamentos de todas as agendas", async () => {
    vi.mocked(captacaoService.searchByPerson).mockResolvedValue({ items: [row], limit: 100 });
    renderDialog();
    fireEvent.change(screen.getByLabelText("CPF do titular"), { target: { value: "529.982.247-25" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    await waitFor(() => expect(captacaoService.searchByPerson).toHaveBeenCalledWith({ cpf: "52998224725" }));
    expect(await screen.findByText("Doação Centro")).toBeInTheDocument();
    expect(screen.getByText("Maria Silva")).toBeInTheDocument();
    expect(screen.getByText(/1 agendamento\(s\) encontrado\(s\)/)).toBeInTheDocument();
  });

  it("busca por e-mail e mostra estado vazio amigável", async () => {
    vi.mocked(captacaoService.searchByPerson).mockResolvedValue({ items: [], limit: 100 });
    renderDialog();
    fireEvent.click(screen.getByLabelText("E-mail"));
    fireEvent.change(screen.getByLabelText("E-mail do titular"), { target: { value: "Maria@Example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    await waitFor(() => expect(captacaoService.searchByPerson).toHaveBeenCalledWith({ email: "maria@example.com" }));
    expect(await screen.findByText(/Nenhum agendamento encontrado para este titular/)).toBeInTheDocument();
  });

  it("erro de campo do back aparece junto ao campo", async () => {
    vi.mocked(captacaoService.searchByPerson).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { cpf: "CPF inválido" }));
    renderDialog();
    fireEvent.change(screen.getByLabelText("CPF do titular"), { target: { value: "529.982.247-25" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    expect(await screen.findByText("CPF inválido")).toBeInTheDocument();
  });

  it("abre o detalhe a partir do resultado", async () => {
    vi.mocked(captacaoService.searchByPerson).mockResolvedValue({ items: [row], limit: 100 });
    vi.mocked(captacaoService.getAppointment).mockReturnValue(new Promise(() => {}));
    renderDialog();
    fireEvent.change(screen.getByLabelText("CPF do titular"), { target: { value: "52998224725" } });
    fireEvent.click(screen.getByRole("button", { name: /Buscar/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Detalhes do agendamento .* em Doação Centro/ }));
    await waitFor(() => expect(captacaoService.getAppointment).toHaveBeenCalledWith(55));
    expect(within(await screen.findByRole("dialog", { name: "Agendamento" })).getByText("Carregando dados do agendamento.")).toBeInTheDocument();
  });
});
