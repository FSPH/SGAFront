import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { createAgenda: vi.fn(), updateAgenda: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaFormDialog } from "./AgendaFormDialog";
import { makeAgenda, services, units } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderDialog = (agenda = makeAgenda(), onSaved = vi.fn()) =>
  render(<AgendaFormDialog open agenda={agenda} units={units} services={services} onClose={vi.fn()} onSaved={onSaved} />);

describe("AgendaFormDialog", () => {
  it("preenche os dados da agenda em edição, incluindo os campos do doador", () => {
    renderDialog(makeAgenda({ requiredFields: { cpf: "OPTIONAL" } }));
    expect(screen.getByLabelText("Nome *")).toHaveValue("Doação Centro");
    expect(screen.getByLabelText("Vagas por horário *")).toHaveValue("2");
    expect(screen.getByRole("radiogroup", { name: "CPF" })).toBeInTheDocument();
    expect(document.getElementById("agenda-requiredFields-cpf-OPTIONAL")).toHaveAttribute("data-state", "checked");
    expect(document.getElementById("agenda-requiredFields-phone-OFF")).toHaveAttribute("data-state", "checked");
  });

  it("valida localmente e foca o primeiro campo com erro, sem chamar a API", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText(/Intervalo entre horários/), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText(/Informe o nome/)).toBeInTheDocument();
    expect(screen.getByText(/Entre 5 e 720 minutos/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Nome *")).toHaveFocus());
    expect(screen.getByLabelText("Nome *")).toHaveAttribute("aria-invalid", "true");
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
  });

  it("mostra os erros por campo do back (ApiError.fields) junto ao campo e no resumo", async () => {
    vi.mocked(captacaoService.updateAgenda).mockRejectedValue(
      new ApiError("Já existe uma agenda com este endereço", 409, "SLUG_TAKEN", { slug: "Em uso", serviceId: "Serviço não pertence à unidade" }),
    );
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Em uso")).toBeInTheDocument();
    expect(screen.getByText("Serviço não pertence à unidade")).toBeInTheDocument();
    const slug = screen.getByLabelText("Endereço público (slug) *");
    expect(slug).toHaveAttribute("aria-invalid", "true");
    expect(slug.getAttribute("aria-describedby")).toContain("agenda-slug-err");
    expect(screen.getByRole("alert")).toHaveTextContent("Revise os campos destacados.");
  });

  it("erro do back sem campo conhecido aparece no resumo", async () => {
    vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Agenda não encontrada", 404, "NOT_FOUND"));
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada");
  });

  it("envia o payload completo e só os campos do doador pedidos", async () => {
    const saved = makeAgenda({ name: "Novo nome" });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(saved);
    const onSaved = vi.fn();
    renderDialog(makeAgenda(), onSaved);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Novo nome" } });
    fireEvent.click(document.getElementById("agenda-requiredFields-cpf-REQUIRED")!);
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, false));
    expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, expect.objectContaining({
      name: "Novo nome",
      slug: "doacao-centro", // edição não regenera o slug
      unitId: 1,
      serviceId: 10,
      dailyCapacity: null,
      requiredFields: { phone: "REQUIRED", cpf: "REQUIRED" },
    }));
  });

  it("faixa etária trava a data de nascimento em Obrigatório, explica e envia REQUIRED", async () => {
    const saved = makeAgenda();
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(saved);
    renderDialog(makeAgenda({ requiredFields: { phone: "REQUIRED" } }));
    const birth = screen.getByRole("radiogroup", { name: "Data de nascimento" });
    expect(document.getElementById("agenda-requiredFields-birthDate-OFF")).toHaveAttribute("data-state", "checked");
    expect(birth).not.toHaveAttribute("data-disabled");

    fireEvent.change(screen.getByLabelText("Idade mínima"), { target: { value: "16" } });
    fireEvent.change(screen.getByLabelText("Idade máxima"), { target: { value: "69" } });
    expect(document.getElementById("agenda-requiredFields-birthDate-REQUIRED")).toHaveAttribute("data-state", "checked");
    expect(document.getElementById("agenda-requiredFields-birthDate-OFF")).toBeDisabled();
    expect(birth).toHaveAccessibleDescription(/Sempre obrigatória enquanto houver idade mínima/);
    expect(screen.getByText(/Faixa aplicada: de 16 a 69 anos/)).toBeInTheDocument();
    expect(screen.getByText(/abaixo de 18 já faz a agenda aceitar menores/)).toBeInTheDocument();

    // Aceita menores (minAge < 18) e está ativa: exige a autorização do responsável.
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Agenda que aceita menores exige o texto de autorização do responsável")).toBeInTheDocument();
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Autorização do responsável/), { target: { value: "Autorizo a doação do menor sob minha responsabilidade." } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(captacaoService.updateAgenda).toHaveBeenCalled());
    expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, expect.objectContaining({
      minAge: 16, maxAge: 69, acceptsMinors: false,
      guardianConsentText: "Autorizo a doação do menor sob minha responsabilidade.",
      healthConsentText: null,
      requiredFields: { phone: "REQUIRED", birthDate: "REQUIRED" },
    }));
  });

  it("sem política de idade, a data de nascimento volta à escolha anterior", () => {
    renderDialog(makeAgenda({ requiredFields: { birthDate: "OPTIONAL" } }));
    fireEvent.click(screen.getByLabelText("Aceita menores de 18 anos"));
    expect(document.getElementById("agenda-requiredFields-birthDate-REQUIRED")).toHaveAttribute("data-state", "checked");
    expect(screen.getByText(/Faixa aplicada: 0 anos ou mais/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Aceita menores de 18 anos"));
    expect(document.getElementById("agenda-requiredFields-birthDate-OPTIONAL")).toHaveAttribute("data-state", "checked");
    expect(screen.getByText("Sem checagem de idade.")).toBeInTheDocument();
  });

  it("valida a faixa etária (0..120 e mínimo <= máximo) no campo idade máxima", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("Idade mínima"), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Idade máxima"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Idade mínima deve ser menor ou igual à máxima")).toBeInTheDocument();
    expect(screen.getByLabelText("Idade máxima")).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(screen.getByLabelText("Idade máxima"), { target: { value: "130" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Entre 0 e 120 anos (ou vazio)")).toBeInTheDocument();
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
  });

  it("agenda ativa exige aviso com 200+ caracteres e mostra o contador", async () => {
    renderDialog(makeAgenda({ privacyNotice: "Aviso curto." }));
    expect(screen.getByText(/\(12\/200\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Aviso de privacidade deve ter ao menos 200 caracteres")).toBeInTheDocument();
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
  });

  it("rascunho pode salvar com aviso curto (a regra vale só para ativar)", async () => {
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(makeAgenda({ status: "DRAFT" }));
    renderDialog(makeAgenda({ status: "DRAFT", privacyNotice: null, publishedQuestionnaireId: 3, acceptsMinors: true }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(captacaoService.updateAgenda).toHaveBeenCalled());
  });

  it("agenda ativa com questionário publicado exige o consentimento de dados de saúde", async () => {
    renderDialog(makeAgenda({ publishedQuestionnaireId: 3 }));
    expect(screen.getByLabelText("Consentimento de dados de saúde *")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Agenda ativa com questionário exige o texto do consentimento de dados de saúde")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Consentimento de dados de saúde *")).toHaveFocus());
  });

  it("erros de campo do back (maxAge, healthConsentText, guardianConsentText) aparecem junto ao campo", async () => {
    vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
      maxAge: "Idade mínima deve ser menor ou igual à máxima",
      healthConsentText: "Agenda ativa com questionário exige o texto do consentimento de dados de saúde",
      guardianConsentText: "Agenda que aceita menores exige o texto de autorização do responsável",
    }));
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Idade mínima deve ser menor ou igual à máxima")).toBeInTheDocument();
    expect(screen.getByLabelText(/Consentimento de dados de saúde/)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText(/Autorização do responsável/).getAttribute("aria-describedby")).toContain("agenda-guardianConsentText-err");
    expect(screen.getByRole("alert")).toHaveTextContent("Revise os campos destacados.");
  });

  it("avisa que a versão do consentimento sobe sozinha ao mudar um dos textos", () => {
    renderDialog(makeAgenda({ consentVersion: "3" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText(/Sobe sozinha ao salvar/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Consentimento de dados de saúde/), { target: { value: "Autorizo o uso dos dados de saúde." } });
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("Você alterou: consentimento de dados de saúde.");
    expect(notice).toHaveTextContent("a versão do consentimento sobe automaticamente (hoje: 3)");

    fireEvent.change(screen.getByLabelText("Versão do consentimento *"), { target: { value: "2026-11" } });
    expect(screen.getByRole("status")).toHaveTextContent("A versão informada (2026-11) será usada no lugar do aumento automático.");
  });

  it("na criação, o slug acompanha o nome até ser editado à mão", () => {
    render(<AgendaFormDialog open agenda={null} units={units} services={services} defaultUnitId={1} onClose={vi.fn()} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Coleta Itinerante" } });
    expect(screen.getByLabelText("Endereço público (slug) *")).toHaveValue("coleta-itinerante");
    fireEvent.change(screen.getByLabelText("Endereço público (slug) *"), { target: { value: "coleta" } });
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Coleta Itinerante 2" } });
    expect(screen.getByLabelText("Endereço público (slug) *")).toHaveValue("coleta");
  });
});
