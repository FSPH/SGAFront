import { describe, it, expect, vi, afterEach, beforeAll, afterAll, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { createCampanha: vi.fn(), listParceiros: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { services, units } from "../testFixtures";
import { CampanhaWizard } from "./CampanhaWizard";
import { DRAFT_VERSION } from "./campanhaDraft";
import { toForm } from "./campanhaLogic";
import { makeCampanha } from "./testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

// Os cenários usam o período 2026-11-01..2026-11-30: congelamos a data DENTRO dele (só Date, sem travar timers): o teste não
// "vence" com o tempo e a revisão não mostra aviso de período (só o alerta de erro do servidor).
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-15T12:00:00")); });
afterAll(() => { vi.useRealTimers(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

const create = vi.mocked(captacaoService.createCampanha);
vi.mocked(captacaoService.listParceiros).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
const renderWizard = (onDone = vi.fn(), onCancel = vi.fn()) =>
  render(<CampanhaWizard units={units} services={services} onDone={onDone} onCancel={onCancel} />);

const next = () => fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const pick = async (trigger: string, option: string) => {
  fireEvent.keyDown(screen.getByRole("combobox", { name: trigger }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const stepText = (n: number, label: string) => screen.findByText(new RegExp(`Etapa ${n} de 8: ${label}`));

/** Preenche só os obrigatórios e para na revisão (etapa 8). */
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
  await stepText(6, "Divulgação");
  next();
  await stepText(7, "Orçamento e notas");
  next();
  await stepText(8, "Revisão");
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
    expect(screen.getByText(/Etapa 2 de 8/)).toBeInTheDocument();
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
    await stepText(6, "Divulgação");
  });

  it("público: dados pedidos ao doador com dicas, nascimento travado com faixa etária e CPF livre; vai na revisão e no corpo", async () => {
    create.mockResolvedValue(makeCampanha({ id: 9, status: "DRAFT", effectiveStatus: "DRAFT" }));
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next(); type(/^Início/, "2026-11-01"); type(/^Fim/, "2026-11-30");
    next(); await pick("Unidade *", "Hemocentro"); await pick("Serviço da unidade *", "Coleta");
    next(); type(/Meta de doadores/, "300");
    next(); await stepText(5, "Público");
    const group = (name: string) => within(screen.getByRole("radiogroup", { name }));
    expect(screen.getByText(/Vale como padrão para agendas geradas depois\. Agendas já existentes não mudam\./)).toBeInTheDocument();
    expect(screen.getByText("O CPF só é exigido se a agenda gerada dispensar o e-mail: aí ele vira a única identificação do doador. Prefira manter o e-mail obrigatório para não coletar o CPF.")).toBeInTheDocument();
    // padrão: telefone obrigatório; nascimento livre sem faixa etária
    expect(group("Telefone").getByRole("radio", { name: "Obrigatório" })).toBeChecked();
    expect(group("Data de nascimento").getByRole("radio", { name: "Não pedir" })).toBeChecked();
    expect(group("Data de nascimento").getByRole("radio", { name: "Opcional" })).not.toBeDisabled();
    // faixa etária trava o nascimento em Obrigatório; o CPF continua livre
    type(/Idade máxima/, "60");
    expect(group("Data de nascimento").getByRole("radio", { name: "Obrigatório" })).toBeChecked();
    expect(group("Data de nascimento").getByRole("radio", { name: "Opcional" })).toBeDisabled();
    expect(screen.getByText(/Sempre obrigatória enquanto houver idade/)).toBeInTheDocument();
    expect(group("CPF").getByRole("radio", { name: "Opcional" })).not.toBeDisabled();
    fireEvent.click(group("CPF").getByRole("radio", { name: "Opcional" }));
    expect(group("CPF").getByRole("radio", { name: "Opcional" })).toBeChecked();
    next(); await stepText(6, "Divulgação");
    next(); await stepText(7, "Orçamento e notas");
    next(); await stepText(8, "Revisão");
    expect(screen.getByText("Nome; Telefone (obrigatório); CPF (opcional); Data de nascimento (obrigatório)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].requiredFields).toEqual({ phone: "REQUIRED", cpf: "OPTIONAL", birthDate: "REQUIRED" });
  });

  it("público fechado exige o parceiro, escolhido na própria etapa Público", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão");
    await pick("Tipo de ação *", "Mutirão");
    next(); type(/^Início/, "2026-11-01"); type(/^Fim/, "2026-11-30");
    next(); await pick("Unidade *", "Hemocentro"); await pick("Serviço da unidade *", "Coleta");
    next(); type(/Meta de doadores/, "300");
    next(); await stepText(5, "Público");
    fireEvent.click(screen.getByRole("radio", { name: /Fechado/ }));
    // o seletor de parceiro aparece na etapa Público assim que o público é fechado
    expect(screen.getByRole("combobox", { name: /^Parceiro/ })).toBeInTheDocument();
    next();
    expect(await screen.findByText("Público fechado exige um parceiro")).toBeInTheDocument();
    // a etapa não avança
    expect(screen.getByText(/Etapa 5 de 8: Público/)).toBeInTheDocument();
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
    expect(await screen.findByText(/Etapa 4 de 8: Metas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    await stepText(8, "Revisão");

    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(created));
    expect(create.mock.calls[0][0]).toMatchObject({
      name: "Mutirão de Verão", slug: "mutirao-de-verao", campaignCode: "MUTIRAO-DE-VERAO", actionType: "MUTIRAO", startsOn: "2026-11-01", endsOn: "2026-11-30",
      timezone: "America/Sao_Paulo", unitId: 1, serviceId: 10, locationType: "UNIDADE_FIXA", goalDonors: 300, goalFirstTimePct: null, goalByBloodType: null,
      acceptsMinors: false, priorityBloodTypes: [], audienceKind: "ABERTO", partnerId: null, materialUrls: [], budgetPlanned: null,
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
    expect(await screen.findByText(/Etapa 1 de 8: Identificação/)).toBeInTheDocument();
    expect(screen.getByText("Em uso")).toBeInTheDocument();
    expect(screen.getAllByRole("alert").some((a) => /Revise os campos destacados/.test(a.textContent ?? ""))).toBe(true);

    create.mockRejectedValueOnce(new ApiError("Servidor indisponível", 500));
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    await stepText(8, "Revisão");
    fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Servidor indisponível");
    expect(screen.getByText(/Etapa 8 de 8/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Criar campanha/ })).toBeEnabled();
  });

  it("cancelar sem dados sai direto; com dados pede confirmação", async () => {
    const onCancel = vi.fn();
    renderWizard(vi.fn(), onCancel);
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    type(/Nome da campanha/, "Algo");
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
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

  it("indicador marca com erro (ícone + texto) só etapas já alcançadas que ficaram inválidas", async () => {
    renderWizard();
    expect(screen.queryByText(/\(com erro\)/)).toBeNull();
    type(/Nome da campanha/, "Mutirão de Verão");
    await pick("Tipo de ação *", "Mutirão");
    next();
    await stepText(2, "Período e inscrição");
    expect(screen.queryByText(/\(com erro\)/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Identificação/ }));
    await stepText(1, "Identificação");
    type(/Nome da campanha/, "");
    fireEvent.click(screen.getByRole("button", { name: /Período e inscrição/ }));
    await stepText(2, "Período e inscrição");
    expect(screen.getByRole("button", { name: /Identificação.*\(com erro\)/ })).toBeInTheDocument();
    // Etapas ainda não alcançadas não são sinalizadas, mesmo inválidas.
    expect(screen.getAllByText(/\(com erro\)/)).toHaveLength(1);
  });

  it("metas: aviso amarelo quando a soma por tipo passa da meta e sugestão de primeira vez", async () => {
    renderWizard();
    type(/Nome da campanha/, "Mutirão de Verão");
    await pick("Tipo de ação *", "Mutirão");
    next();
    await stepText(2, "Período e inscrição");
    type(/^Início/, "2026-11-01");
    type(/^Fim/, "2026-11-30");
    next();
    await stepText(3, "Local");
    await pick("Unidade *", "Hemocentro");
    await pick("Serviço da unidade *", "Coleta");
    next();
    await stepText(4, "Metas");
    type(/Meta de doadores/, "100");
    expect(screen.queryByText(/maior que a meta de doadores/)).toBeNull();
    type(/Tipo A\+/, "70");
    type(/Tipo O-/, "40");
    expect(screen.getByText(/maior que a meta de doadores/).closest("[role='note']")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Aplicar sugestão \(30%\)/ }));
    expect(screen.getByLabelText(/primeira vez/)).toHaveValue("30");
    expect(screen.queryByRole("button", { name: /Aplicar sugestão/ })).toBeNull();
    next(); // o aviso não bloqueia
    await stepText(5, "Público");
  });

  describe("rascunho local", () => {
    const KEY = "acorde:campanha-draft:v1:7";
    beforeEach(() => sessionStorage.setItem("_upf", JSON.stringify({ user: { id: 7 } })));
    afterEach(() => sessionStorage.removeItem("_upf"));
    const seed = () => localStorage.setItem(KEY, JSON.stringify({ v: DRAFT_VERSION, savedAt: Date.now(), uid: "7", form: { ...toForm(null), name: "Salva antes", slug: "salva-antes", campaignCode: "SALVA-ANTES" } }));

    it("oferece retomar o rascunho salvo e preenche o formulário", () => {
      seed();
      renderWizard();
      const banner = screen.getByRole("region", { name: "Rascunho salvo" });
      fireEvent.click(within(banner).getByRole("button", { name: /Retomar rascunho/ }));
      expect(screen.queryByRole("region", { name: "Rascunho salvo" })).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Salva antes");
      // slug/código preenchidos contam como editados: não acompanham mais o nome.
      type(/Nome da campanha/, "Outro nome");
      expect(screen.getByLabelText(/Slug|Endereço público/i)).toHaveValue("salva-antes");
    });

    it("Descartar remove o rascunho", () => {
      seed();
      renderWizard();
      fireEvent.click(screen.getByRole("button", { name: "Descartar rascunho" }));
      expect(localStorage.getItem(KEY)).not.toBeNull(); // ainda pede confirmação
      fireEvent.click(screen.getByRole("button", { name: "Confirmar descarte" }));
      expect(localStorage.getItem(KEY)).toBeNull();
      expect(screen.queryByRole("region", { name: "Rascunho salvo" })).not.toBeInTheDocument();
    });

    it("ignora rascunho inválido e salva (com debounce) só o que o formulário tem, sem endereço do parceiro", async () => {
      localStorage.setItem(KEY, "{lixo");
      renderWizard();
      expect(screen.queryByRole("region", { name: "Rascunho salvo" })).not.toBeInTheDocument();
      expect(localStorage.getItem(KEY)).toBeNull();
      type(/Nome da campanha/, "Em andamento");
      await waitFor(() => expect(localStorage.getItem(KEY)).toContain("Em andamento"));
      expect(localStorage.getItem(KEY)).not.toContain("address\":");
    });

    it("sem usuário na sessão não oferece nem grava rascunho", async () => {
      sessionStorage.removeItem("_upf");
      renderWizard();
      type(/Nome da campanha/, "Sem usuario");
      await new Promise((r) => setTimeout(r, 800));
      expect(Object.keys(localStorage).filter((k) => k.startsWith("acorde:campanha-draft:"))).toEqual([]);
    });

    it("Cancelar explícito limpa o rascunho; com initialForm (cópia) o banner não aparece nem salva", async () => {
      seed();
      const onCancel = vi.fn();
      renderWizard(vi.fn(), onCancel);
      fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
      expect(onCancel).toHaveBeenCalled();
      expect(localStorage.getItem(KEY)).toBeNull();
      cleanup();
      seed();
      render(<CampanhaWizard units={units} services={services} initialForm={{ ...toForm(null), name: "Cópia de X", slug: "copia-de-x", campaignCode: "COPIA-DE-X" }} onDone={vi.fn()} onCancel={vi.fn()} />);
      expect(screen.queryByRole("region", { name: "Rascunho salvo" })).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Cópia de X");
      type(/Nome da campanha/, "Cópia de Y");
      await new Promise((r) => setTimeout(r, 800));
      expect(localStorage.getItem(KEY)).not.toContain("Cópia de Y");
    });

    it("criar com sucesso limpa o rascunho", async () => {
      create.mockResolvedValue(makeCampanha());
      renderWizard();
      await fillToReview();
      await waitFor(() => expect(localStorage.getItem(KEY)).not.toBeNull());
      fireEvent.click(screen.getByRole("button", { name: /Criar campanha/ }));
      await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    });
  });
});
