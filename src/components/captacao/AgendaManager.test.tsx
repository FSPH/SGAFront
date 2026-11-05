import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { getAgenda: vi.fn(), getQuestionnaire: vi.fn(), getConsentConfig: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaManager } from "./AgendaManager";
import { makeAgenda, makeConsent } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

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

  it("sinaliza agenda ativa sem janelas como fora do ar e leva à edição", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ regras: [] }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    const onEdit = vi.fn();
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={onEdit} />);
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/fora do ar no site.*falta horários de atendimento/);
    fireEvent.click(screen.getByRole("button", { name: /Corrigir agora/ }));
    expect(onEdit).toHaveBeenCalled();
  });

  it("agenda ativa com janela não mostra o aviso de fora do ar", async () => {
    const regras = [{ kind: "WEEKLY" as const, weekday: 1, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15 }];
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ regras }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={vi.fn()} />);
    await screen.findByRole("tab", { name: /Horários/ });
    expect(screen.queryByText(/fora do ar no site/)).not.toBeInTheDocument();
  });

  it("administrador: lê o consentimento global e bloqueia a publicação do questionário se falta o texto de saúde", async () => {
    sessionStorage.setItem("_nav_m", JSON.stringify(["/admin"]));
    vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ healthConsentText: null }));
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ publishedQuestionnaireId: 3 }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={vi.fn()} />);
    expect(await screen.findByText(/Publicação bloqueada|Não há rascunho/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("link", { name: /Abrir Configurações/ })).toBeInTheDocument());
  });

  it("quem não é administrador nem consulta o consentimento global (sem chamada, sem erro)", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ publishedQuestionnaireId: 3 }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    render(<AgendaManager {...props} onBack={vi.fn()} onEdit={vi.fn()} />);
    await screen.findByRole("tab", { name: /Horários/ });
    expect(captacaoService.getConsentConfig).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: /Abrir Configurações/ })).not.toBeInTheDocument();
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
