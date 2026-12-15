import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getQuestionnaire: vi.fn(), saveQuestionnaire: vi.fn(), publishQuestionnaire: vi.fn() },
}));

import { captacaoService } from "@/services/captacaoService";
import type { Questionario, QuestionnaireState } from "@/shared/captacao";
import { ApiError } from "@/lib/apiClient";
import { QuestionnaireEditor } from "./QuestionnaireEditor";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const published: Questionario = {
  id: 1, version: 1, status: "PUBLISHED", title: "Triagem", publishedAt: "2026-10-01T12:00:00.000Z",
  perguntas: [
    { key: "peso", text: "Qual seu peso?", helpText: null, type: "NUMBER", required: true, opcoes: [] },
    { key: "jejum", text: "Está em jejum?", helpText: null, type: "BOOLEAN", required: true, opcoes: [] },
  ],
  regras: [{ perguntaKey: "peso", operator: "LT", value: 50, description: "peso mínimo" }],
};
const state = (p: Partial<QuestionnaireState> = {}): QuestionnaireState => ({ draft: null, published, versions: [], ...p });

describe("QuestionnaireEditor", () => {
  it("carrega a versão publicada e mostra o estado (publicado, sem rascunho)", async () => {
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state());
    render(<QuestionnaireEditor agendaId={7} />);
    expect(await screen.findByText(/Publicado v1/)).toBeInTheDocument();
    expect(screen.getByLabelText("Texto da pergunta 1")).toHaveValue("Qual seu peso?");
    expect(screen.getByRole("button", { name: /Publicar/ })).toBeDisabled();
    expect(screen.getByText(/Não há rascunho pendente/)).toBeInTheDocument();
  });

  it("mostra erro de carga com opção de tentar novamente", async () => {
    vi.mocked(captacaoService.getQuestionnaire).mockRejectedValueOnce(new Error("Falha de rede")).mockResolvedValue(state());
    render(<QuestionnaireEditor agendaId={7} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha de rede");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByText(/Publicado v1/)).toBeInTheDocument();
  });

  it("reordena perguntas pelos botões e remove regras da pergunta excluída", async () => {
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state());
    render(<QuestionnaireEditor agendaId={7} />);
    await screen.findByText(/Publicado v1/);
    expect(screen.getByRole("button", { name: "Mover pergunta 1 para cima" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Mover pergunta 1 para baixo" }));
    expect(screen.getByLabelText("Texto da pergunta 1")).toHaveValue("Está em jejum?");
    expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();
    expect(screen.getByText(/Salve o rascunho antes de publicar/)).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Remover regra 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remover pergunta 2" })); // "Qual seu peso?" agora é a 2ª
    expect(screen.queryByRole("button", { name: "Remover regra 1" })).not.toBeInTheDocument();
  });

  it("nova pergunta sugere a chave a partir do texto e valida opções de escolha", async () => {
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state({ published: null }));
    render(<QuestionnaireEditor agendaId={7} />);
    await screen.findByText("Nenhuma versão publicada");
    fireEvent.click(screen.getByRole("button", { name: /Adicionar pergunta/ }));
    fireEvent.change(screen.getByLabelText("Texto da pergunta 1"), { target: { value: "Já doou antes?" } });
    expect(screen.getByLabelText("Chave técnica")).toHaveValue("ja_doou_antes");

    fireEvent.change(screen.getByLabelText("Tipo de resposta"), { target: { value: "SINGLE_CHOICE" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar rascunho/ }));
    expect(await screen.findByText("Preencha valor e rótulo de todas as opções")).toBeInTheDocument();
    expect(captacaoService.saveQuestionnaire).not.toHaveBeenCalled();
  });

  it("salva o rascunho e publica após confirmação", async () => {
    const draft = { ...published, id: 2, version: 2, status: "DRAFT" as const, publishedAt: null };
    vi.mocked(captacaoService.getQuestionnaire)
      .mockResolvedValueOnce(state())
      .mockResolvedValueOnce(state({ draft }))
      .mockResolvedValue(state({ published: { ...draft, status: "PUBLISHED" } }));
    vi.mocked(captacaoService.saveQuestionnaire).mockResolvedValue(draft);
    vi.mocked(captacaoService.publishQuestionnaire).mockResolvedValue({ ...draft, status: "PUBLISHED" });
    render(<QuestionnaireEditor agendaId={7} />);
    await screen.findByText(/Publicado v1/);

    fireEvent.change(screen.getByLabelText("Título (opcional)"), { target: { value: "Triagem 2" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar rascunho/ }));
    await waitFor(() => expect(captacaoService.saveQuestionnaire).toHaveBeenCalledTimes(1));
    expect(vi.mocked(captacaoService.saveQuestionnaire).mock.calls[0][1]).toMatchObject({
      title: "Triagem 2",
      perguntas: [{ key: "peso" }, { key: "jejum" }],
      regras: [{ perguntaKey: "peso", operator: "LT", value: 50, description: "peso mínimo" }],
    });
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Entendido" }));
    expect(await screen.findByText(/Rascunho v2 não publicado/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Publicar/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/versão publicada atual será arquivada/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }));
    await waitFor(() => expect(captacaoService.publishQuestionnaire).toHaveBeenCalledWith(7));
    expect(await screen.findByText("Questionário publicado")).toBeInTheDocument();
  });

  it("cada regra escolhe o resultado: inelegível (padrão) ou gerar alerta (DDSGA-32)", async () => {
    const draft = { ...published, id: 2, version: 2, status: "DRAFT" as const, publishedAt: null };
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state({ draft }));
    vi.mocked(captacaoService.saveQuestionnaire).mockResolvedValue(draft);
    render(<QuestionnaireEditor agendaId={7} />);
    await screen.findByText(/Rascunho v2 não publicado/);

    expect(screen.getByRole("heading", { name: "Regras" })).toBeInTheDocument(); // não é mais só "inelegibilidade"
    const resultado = screen.getByLabelText("Então");
    expect(resultado).toHaveValue("INELIGIBLE"); // regra existente, sem `action`, segue inelegível
    expect(within(resultado).getAllByRole("option").map((o) => o.textContent)).toEqual(["Tornar inelegível", "Gerar alerta"]);

    fireEvent.change(resultado, { target: { value: "ALERT" } });
    expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Salvar rascunho/ }));
    await waitFor(() => expect(captacaoService.saveQuestionnaire).toHaveBeenCalledTimes(1));
    expect(vi.mocked(captacaoService.saveQuestionnaire).mock.calls[0][1].regras).toEqual([
      { perguntaKey: "peso", operator: "LT", value: 50, description: "peso mínimo", action: "ALERT" },
    ]);
  });

  it("regra nova nasce como inelegível e a opção de alerta fica por regra", async () => {
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state());
    render(<QuestionnaireEditor agendaId={7} />);
    await screen.findByText(/Publicado v1/);
    fireEvent.click(screen.getByRole("button", { name: /Adicionar regra/ }));
    const selects = screen.getAllByLabelText("Então");
    expect(selects).toHaveLength(2);
    expect(selects[1]).toHaveValue("INELIGIBLE");
    fireEvent.change(selects[1], { target: { value: "ALERT" } });
    expect(selects[0]).toHaveValue("INELIGIBLE"); // mudar uma regra não afeta as outras
  });

  it("agenda ativa sem consentimento de saúde global: publicação bloqueada com explicação e atalho para Admin > Configurações", async () => {
    const draft = { ...published, id: 2, version: 2, status: "DRAFT" as const, publishedAt: null };
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state({ draft }));
    render(<QuestionnaireEditor agendaId={7} healthConsentMissing />);
    await screen.findByText(/Rascunho v2 não publicado/);
    expect(screen.getByRole("button", { name: /Publicar/ })).toBeDisabled();
    expect(screen.getByText(/Publicação bloqueada: falta o consentimento de dados de saúde global/)).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/consentimento de dados de saúde global/);
    const link = screen.getByRole("link", { name: /Abrir Configurações/ });
    expect(link).toHaveAttribute("href", "#/admin/configuracoes");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("erro fields.healthConsentText do back ao publicar vira mensagem acionável", async () => {
    const draft = { ...published, id: 2, version: 2, status: "DRAFT" as const, publishedAt: null };
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(state({ draft }));
    vi.mocked(captacaoService.publishQuestionnaire).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
      healthConsentText: "Agenda ativa com questionário exige o consentimento de dados de saúde global (Admin > Configurações)",
    }));
    const onPublished = vi.fn();
    render(<QuestionnaireEditor agendaId={7} onPublished={onPublished} />);
    await screen.findByText(/Rascunho v2 não publicado/);
    fireEvent.click(screen.getByRole("button", { name: /Publicar/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Publicar" }));
    expect(await screen.findByText(/exige o consentimento de dados de saúde global.*Configure o consentimento global em Admin > Configurações/)).toBeInTheDocument();
    expect(onPublished).not.toHaveBeenCalled();
  });
});
