import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { createCampanha: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { services, units } from "../testFixtures";
import { CampanhaWizard } from "./CampanhaWizard";
import { makeCampanha } from "./testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const create = vi.mocked(captacaoService.createCampanha);
const renderWizard = (onDone = vi.fn(), onCancel = vi.fn()) =>
  render(<CampanhaWizard units={units} services={services} onDone={onDone} onCancel={onCancel} />);

const next = () => fireEvent.click(screen.getByRole("button", { name: /Avançar/ }));
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = async (trigger: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: trigger }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const stepText = (n: number, label: string) => screen.findByText(new RegExp(`Etapa ${n} de 9: ${label}`));

/** Preenche só os obrigatórios e para na revisão (etapa 9). */
async function fillToReview(overrides: { start?: string; end?: string } = {}) {
  type(/Nome da campanha/, "Mutirão de Verão");
  await pick("Tipo de ação *", "Mutirão");
  next();
  await stepText(2, "Período e inscrição");
  type(/^Início/, overrides.start ?? "2026-11-01");
  type(/^Fim/, overrides.end ?? "2026-11-30");
  next();
  await stepText(3, "Local");
  await pick("Unidade *", "Hemocentro");
  await pick("Serviço da unidade *", "Coleta");
  next();
  await stepText(4, "Metas");
  type(/Meta de doadores/, "300");
  next();
  await stepText(5, "Público");
  next();
  await stepText(6, "Coordenação e parceiros");
  type(/Coordenador\(a\)/, "Maria Souza");
  next();
  await stepText(7, "Divulgação");
  next();
  await stepText(8, "Orçamento e notas");
  next();
  await stepText(9, "Revisão");
}

describe("CampanhaWizard", () => {
  it("valida a etapa 1 localmente, foca o primeiro campo com erro e não chama a API", async () => {
    renderWizard();
    next();
    expect(await screen.findByText(/Entre 2 e 150 caracteres/)).toBeInTheDocument();
    expect(screen.getByText("Selecione o tipo de ação")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(/Nome da campanha/)).toHaveFocus());
    expect(screen.getByLabelText(/Nome da campanha/)).toHaveAttribute("aria-invalid", "true");
    expect(create).not.toHaveBeenCalled();
  });

  it("deriva slug e código do nome até serem editados à mão", () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão de Verão");
    expect(screen.getByLabelText(/Identificador/)).toHaveValue("mutirao-de-verao");
    expect(screen.getByLabelText(/Código da campanha/)).toHaveValue("MUTIRAO-DE-VERAO");
    type(/Código da campanha/, "mv-2026");
    expect(screen.getByLabelText(/Código da campanha/)).toHaveValue("MV-2026");
    type(/Nome da campanha/, "Outro nome");
    expect(screen.getByLabelText(/Identificador/)).toHaveValue("outro-nome");
    expect(screen.getByLabelText(/Código da campanha/)).toHaveValue("MV-2026");
  });

  it("período: avisa que fora do período/não ativa tira as agendas do ar e que ativa não iniciada fica fechada", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next();
    await stepText(2, "Período e inscrição");
    const notes = screen.getAllByRole("note").map((n) => n.textContent).join(" ");
    expect(notes).toMatch(/agendas vinculadas saem do ar/);
    expect(notes).toMatch(/janela de inscrição/);
    expect(notes).toMatch(/ainda não começou continua fechada ao público/);
    expect(notes).toMatch(/não pré-abre a oferta/);
    expect(screen.getByText(/bloqueia/)).toBeInTheDocument();
    // Fim antes do início: erro no campo e a etapa não avança.
    type(/^Início/, "2026-12-01");
    type(/^Fim/, "2026-11-01");
    next();
    expect(await screen.findByText("O fim deve ser igual ou posterior ao início")).toBeInTheDocument();
    expect(screen.getByText(/Etapa 2 de 9/)).toBeInTheDocument();
  });

  it("local: serviços só da unidade escolhida; trocar a unidade limpa o serviço", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next();
    type(/^Início/, "2026-11-01");
    type(/^Fim/, "2026-11-30");
    next();
    await stepText(3, "Local");
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    await pick("Unidade *", "Hemocentro");
    await pick("Serviço da unidade *", "Coleta");
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toHaveTextContent("Coleta");
    await pick("Unidade *", "Unidade Norte");
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).not.toHaveTextContent("Coleta");
  });

  it("metas: avisa que a meta por tipo sanguíneo não reserva vaga; público: prioritários em multi-seleção", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next(); type(/^Início/, "2026-11-01"); type(/^Fim/, "2026-11-30");
    next(); await pick("Unidade *", "Hemocentro"); await pick("Serviço da unidade *", "Coleta");
    next();
    await stepText(4, "Metas");
    expect(screen.getByText(/Não reserva vagas/)).toBeInTheDocument();
    expect(screen.getByText(/somente indicadores/)).toBeInTheDocument();
    expect(screen.getByLabelText("Tipo O-")).toBeInTheDocument();
    type("Tipo O-", "40");
    type(/Meta de doadores/, "300");
    next();
    await stepText(5, "Público");
    fireEvent.click(screen.getByRole("checkbox", { name: "A+" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "O-" }));
    expect(screen.getByRole("checkbox", { name: "A+" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "B+" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "A+" }));
    expect(screen.getByRole("checkbox", { name: "A+" })).not.toBeChecked();
  });

  it("idade mínima abaixo de 18 sem aceitar menores bloqueia a etapa Público", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next(); type(/^Início/, "2026-11-01"); type(/^Fim/, "2026-11-30");
    next(); await pick("Unidade *", "Hemocentro"); await pick("Serviço da unidade *", "Coleta");
    next(); type(/Meta de doadores/, "300");
    next();
    await stepText(5, "Público");
    type(/Idade mínima/, "16");
    next();
    expect(await screen.findByText("Idade mínima abaixo de 18 anos exige aceitar menores")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Aceita menores/ }));
    next();
    await stepText(6, "Coordenação e parceiros");
  });

  it("público fechado exige o parceiro na etapa de coordenação", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next(); type(/^Início/, "2026-11-01"); type(/^Fim/, "2026-11-30");
    next(); await pick("Unidade *", "Hemocentro"); await pick("Serviço da unidade *", "Coleta");
    next(); type(/Meta de doadores/, "300");
    next(); await stepText(5, "Público");
    fireEvent.click(screen.getByRole("radio", { name: /Fechado/ }));
    next(); await stepText(6, "Coordenação e parceiros");
    type(/Coordenador\(a\)/, "Maria");
    next();
    expect(await screen.findByText("Público fechado exige o nome do parceiro")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Parceiro/)).toHaveAttribute("aria-required", "true");
  });

  it("revisão: resume tudo, avisa que nasce como rascunho e cria com o corpo da API", async () => {
    const created = makeCampanha({ id: 9, status: "DRAFT", effectiveStatus: "DRAFT" });
    create.mockResolvedValue(created);
    const onDone = vi.fn();
    renderWizard(onDone);
    await fillToReview();
    expect(screen.getByText(/criada como/)).toHaveTextContent(/rascunho/);
    const id = within(screen.getByRole("region", { name: "Identificação" }));
    expect(id.getByText("Mutirão de Verão", { selector: "dd" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Local" })).getByText("Hemocentro")).toBeInTheDocument();
    // Atalho de edição volta à etapa.
    fireEvent.click(screen.getByRole("button", { name: "Editar Metas (indicadores)" }));
    expect(await screen.findByText(/Etapa 4 de 9: Metas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    await stepText(9, "Revisão");

    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(created));
    expect(create.mock.calls[0][0]).toMatchObject({
      name: "Mutirão de Verão", slug: "mutirao-de-verao", campaignCode: "MUTIRAO-DE-VERAO", actionType: "MUTIRAO", startsOn: "2026-11-01", endsOn: "2026-11-30",
      timezone: "America/Sao_Paulo", unitId: 1, serviceId: 10, locationType: "UNIDADE_FIXA", goalDonors: 300, goalBags: null, goalByBloodType: null,
      acceptsMinors: false, priorityBloodTypes: [], audienceKind: "ABERTO", coordinatorName: "Maria Souza", materialUrls: [], budgetPlanned: null,
    });
    expect(create.mock.calls[0][0]).not.toHaveProperty("status");
  });

  it("revisão avisa quando o período já terminou ou ainda não começou", async () => {
    renderWizard();
    await fillToReview({ start: "2020-01-01", end: "2020-01-31" });
    expect(screen.getByRole("alert")).toHaveTextContent(/não será possível ativar/);
  });

  it("erro do servidor com campo conhecido volta à etapa do campo; sem campo, vai ao resumo", async () => {
    create.mockRejectedValueOnce(new ApiError("Já existe", 409, "CAMPAIGN_CONFLICT", { campaignCode: "Em uso" }));
    renderWizard();
    await fillToReview();
    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    expect(await screen.findByText(/Etapa 1 de 9: Identificação/)).toBeInTheDocument();
    expect(screen.getByText("Em uso")).toBeInTheDocument();
    expect(screen.getAllByRole("alert").some((a) => /Revise os campos destacados/.test(a.textContent ?? ""))).toBe(true);

    create.mockRejectedValueOnce(new ApiError("Servidor indisponível", 500));
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    await stepText(9, "Revisão");
    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Servidor indisponível");
    expect(screen.getByText(/Etapa 9 de 9/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Criar campanha/ })).toBeEnabled();
  });

  it("cancelar sem dados sai direto; com dados pede confirmação", async () => {
    const onCancel = vi.fn();
    renderWizard(vi.fn(), onCancel);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    type(/Nome da campanha/, "Algo");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("o stepper só libera etapas já alcançadas e Voltar funciona", async () => {
    renderWizard();
    expect(screen.queryByRole("button", { name: /Período e inscrição/ })).not.toBeInTheDocument();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next();
    await stepText(2, "Período e inscrição");
    fireEvent.click(screen.getByRole("button", { name: /Voltar/ }));
    await stepText(1, "Identificação");
    expect(screen.getByRole("button", { name: /Período e inscrição/ })).toBeInTheDocument();
  });
});
