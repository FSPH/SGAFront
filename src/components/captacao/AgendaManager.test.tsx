import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { getAgenda: vi.fn(), getQuestionnaire: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaManager } from "./AgendaManager";
import { makeAgenda } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const props = { agendaId: 7, unitName: () => "Hemocentro", serviceName: () => "Coleta" };
const emptyQuestionnaire = { draft: null, published: null, versions: [] };

describe("AgendaManager", () => {
  it("mostra abas de configuração e aciona voltar/editar", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda());
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    const onBack = vi.fn();
    const onEdit = vi.fn();
    render(<AgendaManager {...props} onBack={onBack} onEdit={onEdit} />);
    expect(await screen.findByRole("tab", { name: /Horários/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Agendamentos/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Agendas$/ }));
    expect(onBack).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Editar agenda/ }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
  });

  it("sinaliza agenda ativa fora do ar e leva à edição", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ publishedQuestionnaireId: 3, healthConsentText: null }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    const onEdit = vi.fn();
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={onEdit} />);
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/fora do ar no site.*falta texto do consentimento de dados de saúde/);
    fireEvent.click(screen.getByRole("button", { name: /Corrigir agora/ }));
    expect(onEdit).toHaveBeenCalled();
  });

  it("mostra erro de carga com tentar novamente", async () => {
    vi.mocked(captacaoService.getAgenda).mockRejectedValueOnce(new ApiError("Agenda não encontrada", 404)).mockResolvedValue(makeAgenda());
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("tab", { name: /Horários/ })).toBeInTheDocument();
  });
});
