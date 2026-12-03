import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getCampanha: vi.fn(), updateCampanha: vi.fn(), setCampanhaStatus: vi.fn(), deleteCampanha: vi.fn(), listAgendas: vi.fn(), listActionTypes: vi.fn(), linkCampanhaAgenda: vi.fn(), unlinkCampanhaAgenda: vi.fn(), getCampaignInvite: vi.fn() },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { makeAgenda, services, units } from "../testFixtures";
import { CampanhaManager } from "./CampanhaManager";
import { makeCampanha } from "./testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

beforeEach(() => {
  vi.mocked(captacaoService.listActionTypes).mockResolvedValue({ items: [], total: 0 });
  vi.mocked(captacaoService.listAgendas).mockResolvedValue([]);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

const svc = vi.mocked(captacaoService);
const load = (c = makeCampanha()) => svc.getCampanha.mockResolvedValue(c);
const renderManager = (onBack = vi.fn()) => render(<CampanhaManager campanhaId={3} units={units} services={services} onBack={onBack} />);
// Radix Tabs ativa no mouseDown (não no click).
const openTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name, hidden: true }), { button: 0, ctrlKey: false });
/** Abre a aba Dados (a tela abre na Visão geral) e, se informada, a seção pelo menu lateral. */
const openData = async (section?: RegExp) => {
  await screen.findByRole("heading", { level: 1 });
  openTab(/^Dados/);
  if (section) fireEvent.click(within(screen.getByRole("navigation", { name: "Seções dos dados" })).getByRole("button", { name: section }));
};
const confirmWith = async (label: RegExp | string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("CampanhaManager", () => {
  it("abre na Visão geral com cabeçalho (h1, status efetivo, subtítulo), faixa de oferta e abas", async () => {
    load();
    renderManager();
    expect(await screen.findByRole("heading", { level: 1, name: /Mutirão de Verão/ })).toHaveTextContent("Ativa");
    expect(screen.getByText(/MUTIRAO-VERAO/).parentElement).toHaveTextContent("MUTIRAO-VERAO · Mutirão · 01/11 a 30/11/2026");
    expect(screen.getByRole("status")).toHaveTextContent(/No ar/);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Visão geral", "Dados", "Agendas vinculadas (1)"]);
    expect(screen.getByRole("tab", { name: /Visão geral/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Andamento" })).toBeInTheDocument();
  });

  it("aba Dados: menu lateral com as 7 seções e os campos carregados da campanha", async () => {
    load();
    renderManager();
    await openData();
    expect(screen.getByRole("tab", { name: /^Dados/ })).toHaveAttribute("aria-selected", "true");
    const nav = screen.getByRole("navigation", { name: "Seções dos dados" });
    expect(within(nav).getAllByRole("listitem").map((li) => li.textContent?.replace(/\d+/, "").split(/(?=[A-Z])/)[0])).toHaveLength(7);
    for (const name of ["Identificação", "Período e inscrição", "Local", "Metas", "Público", "Divulgação", "Orçamento e notas"]) {
      expect(within(nav).getAllByText(name).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Mutirão de Verão");
    expect(screen.getByLabelText("CEP")).toHaveValue("01001-000");
    expect(screen.getByLabelText(/Abertura das inscrições/)).toHaveValue("2026-11-01");
    expect(screen.getByLabelText(/Horário: abertura das inscrições/)).toHaveValue("08:00");
    // só a seção atual fica visível
    expect(screen.getByLabelText(/Nome da campanha/).closest("[hidden]")).toBeNull();
    expect(screen.getByLabelText("CEP").closest("[hidden]")).not.toBeNull();
    fireEvent.click(within(nav).getByRole("button", { name: /Local/ }));
    expect(screen.getByLabelText("CEP").closest("[hidden]")).toBeNull();
  });

  it("dicas: conteúdo por aba/seção e Ocultar/Mostrar dicas", async () => {
    load();
    renderManager();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText("Como ler a visão geral")).toBeInTheDocument();
    expect(screen.getByText("Projeção no fim:")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar dicas" }));
    expect(screen.queryByText("Como ler a visão geral")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar dicas" }));
    openTab(/^Dados/);
    expect(await screen.findByText("Identificação", { selector: "h3" })).toBeInTheDocument();
    expect(screen.getByText("Identificador (slug):")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Seções dos dados" })).getByRole("button", { name: /Metas/ }));
    expect(screen.getByText("Para que servem as metas")).toBeInTheDocument();
    openTab(/Agendas vinculadas/);
    expect(await screen.findByText("Sobre as agendas da campanha")).toBeInTheDocument();
    expect(screen.getByText("Vincular agenda existente:")).toBeInTheDocument();
  });

  it("ativa ainda não iniciada: avisa que fica fechada ao público; rascunho/pausada: fora do ar", async () => {
    load(makeCampanha({ startsOn: "2026-11-20", endsOn: "2026-12-20" }));
    renderManager();
    expect(await screen.findByRole("status")).toHaveTextContent(/ainda não iniciada.*20\/11\/2026.*fechadas ao público/);
    cleanup();
    load(makeCampanha({ status: "DRAFT", effectiveStatus: "DRAFT" }));
    renderManager();
    expect(await screen.findByRole("status")).toHaveTextContent(/Fora do ar \(rascunho\)/);
  });

  it("ativar pede confirmação explicando o efeito e chama PATCH /status", async () => {
    load(makeCampanha({ status: "DRAFT", effectiveStatus: "DRAFT" }));
    svc.setCampanhaStatus.mockResolvedValue(makeCampanha());
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Ativar" }));
    expect(await screen.findByText(/Antes da data de início elas continuam fechadas/)).toBeInTheDocument();
    expect(svc.setCampanhaStatus).not.toHaveBeenCalled();
    await confirmWith("Sim, ativar");
    await waitFor(() => expect(svc.setCampanhaStatus).toHaveBeenCalledWith(3, "ACTIVE"));
    expect(await screen.findByText("Status atualizado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    await waitFor(() => expect(screen.queryByText("Status atualizado")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ativa");
    // Depois de ativa, as ações passam a ser pausar/encerrar/cancelar.
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar campanha" })).toHaveClass("border-red-300");
    expect(screen.getByRole("button", { name: "Encerrar" })).not.toHaveClass("border-red-300");
  });

  it("pausada: oferece Retomar (volta a ativa) e Encerrar", async () => {
    load(makeCampanha({ status: "PAUSED", effectiveStatus: "PAUSED" }));
    svc.setCampanhaStatus.mockResolvedValue(makeCampanha());
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Retomar" }));
    await confirmWith("Sim, retomar");
    await waitFor(() => expect(svc.setCampanhaStatus).toHaveBeenCalledWith(3, "ACTIVE"));
    expect(await screen.findByText("Status atualizado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    expect(await screen.findByRole("button", { name: "Pausar" })).toBeInTheDocument();
  });

  it("cancelar a confirmação não muda nada; encerrar/cancelar são definitivos", async () => {
    load();
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Encerrar" }));
    expect(await screen.findByText(/Ação definitiva/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(svc.setCampanhaStatus).not.toHaveBeenCalled();
  });

  it("erro ao mudar de status mostra a mensagem do back (período encerrado) e INVALID_TRANSITION recarrega", async () => {
    load(makeCampanha({ status: "DRAFT", effectiveStatus: "DRAFT" }));
    svc.setCampanhaStatus.mockRejectedValueOnce(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { status: "O período já terminou; ajuste a data de fim antes de ativar" }));
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Ativar" }));
    await confirmWith("Sim, ativar");
    expect(await screen.findByText(/O período já terminou/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));

    svc.setCampanhaStatus.mockRejectedValueOnce(new ApiError("x", 409, "INVALID_TRANSITION"));
    fireEvent.click(screen.getByRole("button", { name: "Ativar" }));
    await confirmWith("Sim, ativar");
    expect(await screen.findByText(/não é permitida no estado atual/)).toBeInTheDocument();
    await waitFor(() => expect(svc.getCampanha).toHaveBeenCalledTimes(2));
  });

  it("encerrada: sem ações de status e sem gerar agenda", async () => {
    load(makeCampanha({ effectiveStatus: "ENDED" }));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    for (const name of ["Ativar", "Pausar", "Encerrar", "Cancelar campanha", "Retomar"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    openTab(/Agendas vinculadas/);
    expect(await screen.findByRole("button", { name: /Gerar agenda/ })).toBeDisabled();
    expect(screen.getByText(/não geram nem recebem agendas/)).toBeInTheDocument();
  });

  it("aba Agendas vinculadas: lista, configura e gera agenda pela rota da campanha", async () => {
    load();
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 21, campanhaId: 3, slotCapacity: 4, dailyCapacity: 50 }), makeAgenda({ id: 99, campanhaId: null, slotCapacity: 9 })]);
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    const table = await screen.findByRole("table", { name: "Agendas vinculadas" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Agenda", "Situação", "Capacidade", "Agendados", "Ações"]);
    expect(within(table).getByText("Mutirão de Verão - Agenda")).toBeInTheDocument();
    expect(within(table).getByText("Rascunho")).toBeInTheDocument();
    expect(await within(table).findByText("4 por horário · 50 por dia")).toBeInTheDocument();
    expect(svc.listAgendas).toHaveBeenCalledWith({ unitId: 1, serviceId: 10 });
    fireEvent.click(within(table).getByRole("button", { name: /Abrir agenda/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/agendas/21/configurar");
    fireEvent.click(screen.getByRole("button", { name: /Gerar agenda/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/3/agenda/nova");
  });

  it("capacidade indisponível (falha ao listar): a tabela segue com '—'", async () => {
    load();
    svc.listAgendas.mockRejectedValue(new Error("offline"));
    renderManager();
    await screen.findByRole("heading", { level: 1 });
    openTab(/Agendas vinculadas/);
    const table = await screen.findByRole("table", { name: "Agendas vinculadas" });
    await waitFor(() => expect(svc.listAgendas).toHaveBeenCalled());
    expect(within(table).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("encerrada: Vincular agenda existente fica desabilitado", async () => {
    load(makeCampanha({ effectiveStatus: "CANCELLED" }));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    expect(await screen.findByRole("button", { name: /Vincular agenda existente/ })).toBeDisabled();
  });

  it("vincular agenda existente: abre o diálogo, vincula e recarrega a campanha", async () => {
    load();
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 7, name: "Agenda avulsa", status: "DRAFT", unitId: 1, serviceId: 10 })]);
    svc.linkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 7, name: "Agenda avulsa", campanhaId: 3 }) });
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Vincular agenda existente/ }));
    fireEvent.click(await screen.findByLabelText("Vincular agenda Agenda avulsa"));
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    await waitFor(() => expect(svc.linkCampanhaAgenda).toHaveBeenCalledWith(3, 7));
    expect(await screen.findByText("Agenda vinculada")).toBeInTheDocument();
    await waitFor(() => expect(svc.getCampanha).toHaveBeenCalledTimes(2));
  });

  it("desvincular: confirma explicando o efeito, chama DELETE e recarrega", async () => {
    load();
    svc.unlinkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 21, campanhaId: null }) });
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Desvincular agenda Mutirão de Verão - Agenda/ }));
    expect(await screen.findByText(/deixa de ser limitada pela campanha/)).toBeInTheDocument();
    expect(screen.getByText(/sai dos indicadores/)).toBeInTheDocument();
    expect(svc.unlinkCampanhaAgenda).not.toHaveBeenCalled();
    await confirmWith("Sim, desvincular");
    await waitFor(() => expect(svc.unlinkCampanhaAgenda).toHaveBeenCalledWith(3, 21));
    expect(await screen.findByText("Agenda desvinculada")).toBeInTheDocument();
    await waitFor(() => expect(svc.getCampanha).toHaveBeenCalledTimes(2));
  });

  it("desvincular com erro de domínio: mostra a mensagem e recarrega", async () => {
    load();
    svc.unlinkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "AGENDA_ALREADY_LINKED"));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Desvincular agenda/ }));
    await confirmWith("Sim, desvincular");
    expect(await screen.findByText(/já está vinculada a outra campanha/)).toBeInTheDocument();
    await waitFor(() => expect(svc.getCampanha).toHaveBeenCalledTimes(2));
  });

  it("encerrada (ENDED): vincular desabilitado, mas DESVINCULAR segue habilitado e funciona", async () => {
    load(makeCampanha({ effectiveStatus: "ENDED" }));
    svc.unlinkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 21, campanhaId: null }) });
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    expect(await screen.findByRole("button", { name: /Vincular agenda existente/ })).toBeDisabled();
    const btn = await screen.findByRole("button", { name: /Desvincular agenda/ });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    await confirmWith("Sim, desvincular");
    await waitFor(() => expect(svc.unlinkCampanhaAgenda).toHaveBeenCalledWith(3, 21));
  });

  it("desvincular: Voltar na confirmação não chama a API nem recarrega", async () => {
    load();
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Desvincular agenda/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Voltar" }));
    expect(svc.unlinkCampanhaAgenda).not.toHaveBeenCalled();
    expect(svc.getCampanha).toHaveBeenCalledTimes(1);
  });

  it("desvincular com erro genérico (500): mostra a mensagem e NÃO recarrega a campanha", async () => {
    load();
    svc.unlinkCampanhaAgenda.mockRejectedValue(new ApiError("Falha interna", 500, "INTERNAL"));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Desvincular agenda/ }));
    await confirmWith("Sim, desvincular");
    expect(await screen.findByText("Falha interna")).toBeInTheDocument();
    expect(screen.getByText("Não foi possível desvincular")).toBeInTheDocument();
    expect(svc.getCampanha).toHaveBeenCalledTimes(1);
  });

  it("vincular: erro de domínio no diálogo recarrega a campanha e não mostra o alerta de sucesso", async () => {
    load();
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 7, name: "Agenda avulsa", status: "DRAFT", unitId: 1, serviceId: 10 })]);
    svc.linkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "AGENDA_ALREADY_LINKED"));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    fireEvent.click(await screen.findByRole("button", { name: /Vincular agenda existente/ }));
    fireEvent.click(await screen.findByLabelText("Vincular agenda Agenda avulsa"));
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/já está vinculada a outra campanha/)).toBeInTheDocument();
    await waitFor(() => expect(svc.getCampanha).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Agenda vinculada")).not.toBeInTheDocument();
  });

  it("sem agendas: estado vazio amigável", async () => {
    load(makeCampanha({ agendas: [] }));
    renderManager();
    await screen.findByRole("heading", { level: 1, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    expect(await screen.findByText(/Nenhuma agenda vinculada ainda/)).toBeInTheDocument();
  });

  it("Visão geral: andamento, alertas, ritmo e projeção, contagens e metas (dados agregados)", async () => {
    load();
    renderManager();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("progressbar", { name: "Participantes: 150 de 300" })).toBeInTheDocument();
    expect(screen.getByText(/de 300 participantes \(50%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Dia 10 de 30 · faltam 20 dias/)).toBeInTheDocument();
    expect(screen.getByText("Nenhum alerta no momento.")).toBeInTheDocument();
    const pace = screen.getByRole("region", { name: "Ritmo e projeção" });
    expect(within(pace).getByText("Ritmo (participantes/dia)").nextElementSibling).toHaveTextContent("15");
    expect(within(pace).getByText("Necessário por dia restante").nextElementSibling).toHaveTextContent("7,5");
    expect(within(pace).getByText("Projeção no fim").nextElementSibling).toHaveTextContent("450");
    expect(within(pace).getByText("Taxa de comparecimento").nextElementSibling).toHaveTextContent("97%");
    const counts = screen.getByRole("group", { name: "Contagens" });
    expect(within(counts).getByText("Agendas vinculadas").nextElementSibling).toHaveTextContent("2");
    expect(within(counts).getByText("Compareceram").nextElementSibling).toHaveTextContent("150");
    expect(within(counts).getByText("Faltaram").parentElement).toHaveAttribute("data-alert", "true");
    expect(screen.getByText(/Metas são só indicadores/)).toBeInTheDocument();
    svc.getCampanha.mockResolvedValue(makeCampanha({ id: 3, name: "Atualizada" }));
    fireEvent.click(screen.getByRole("button", { name: /Atualizar/ }));
    expect(await screen.findByRole("heading", { level: 1, name: /Atualizada/ })).toBeInTheDocument();
  });

  it("Visão geral: ritmo abaixo do necessário e taxa de comparecimento em queda geram alertas com os números", async () => {
    const base = makeCampanha();
    load(makeCampanha({ indicators: { ...base.indicators, attended: 20, noShow: 30, progress: { ...base.indicators.progress, donors: { goal: 300, value: 20, pct: 7 } } } }));
    renderManager();
    const alerts = await screen.findByRole("region", { name: "Alertas" });
    const items = within(alerts).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Crítico: ritmo abaixo do necessário");
    expect(items[0]).toHaveTextContent("Para bater a meta são precisos 14 participantes por dia; o ritmo atual é 2.");
    expect(items[0]).toHaveClass("border-l-red-600");
    expect(items[1]).toHaveTextContent("Atenção: taxa de comparecimento em queda");
    expect(items[1]).toHaveClass("border-l-amber-500");
  });

  it("Visão geral: metas personalizadas com chips, barras por opção, 'sem meta definida' e situações prioritárias", async () => {
    load();
    renderManager();
    const card = await screen.findByRole("region", { name: "Metas da campanha" });
    for (const l of ["Prioritária", "Normal", "Atingida"]) expect(within(card).getByText(l)).toBeInTheDocument();
    expect(within(card).getByText("Tipo sanguíneo")).toBeInTheDocument();
    expect(within(card).getByText("Pergunta no agendamento")).toBeInTheDocument();
    expect(within(card).getByText("10 de 40 (25%)")).toBeInTheDocument();
    expect(within(card).getAllByText("prioritária")).toHaveLength(2); // opção O- e a situação
    expect(within(card).getByText("60 de 60 (100%)")).toBeInTheDocument();
    expect(within(card).getByRole("progressbar", { name: "A+: 60 de 60 (100%)" })).toHaveClass("[&>div]:bg-green-600");
    expect(within(card).getByRole("progressbar", { name: /O-: 10 de 40/ })).toHaveClass("[&>div]:bg-red-600");
    expect(within(card).getByText("Sem meta definida: B+ 3")).toBeInTheDocument();
    expect(within(card).getByText("73 de 150 participantes com resposta · 20 sem resposta")).toBeInTheDocument();
    const situacoes = within(card).getByRole("region", { name: "Situações prioritárias" });
    expect(situacoes).toHaveTextContent("Situações prioritárias (1)");
    expect(within(situacoes).getByText("30 de 50 (60%)")).toBeInTheDocument();
  });

  it("Visão geral: meta sem 'perguntar' é 'Registro da equipe'; situação sem meta e estado vazio", async () => {
    const base = makeCampanha();
    load(makeCampanha({
      goals: { ...base.goals, metas: [{ ...base.goals.metas[0], perguntar: false }] },
      goalsProgress: { ...base.goalsProgress, situacoes: [{ id: 9, nome: "Gestante", realizado: 2, meta: null, pct: null, suppressed: false }] },
    }));
    renderManager();
    const card = await screen.findByRole("region", { name: "Metas da campanha" });
    expect(within(card).getByText("Registro da equipe")).toBeInTheDocument();
    expect(within(card).getByText("2 · sem meta definida")).toBeInTheDocument();
    cleanup();
    load(makeCampanha({ goals: { metas: [], situacoes: [] }, goalsProgress: { metas: [], situacoes: [] } }));
    renderManager();
    expect(await screen.findByText(/Esta campanha ainda não tem metas personalizadas/)).toBeInTheDocument();
  });

  it("Visão geral: células suprimidas mostram '<5' acessível, sem barra/pct, e a nota de privacidade", async () => {
    const base = makeCampanha();
    load(makeCampanha({
      goalsProgress: {
        metas: [{
          id: 7, nome: "Tipo sanguíneo", semMeta: { opcoes: 1, realizado: null, suppressed: true }, semResposta: null,
          opcoes: [
            { id: 70, nome: "O-", realizado: null, meta: 40, pct: null, prioritaria: true, suppressed: true },
            { id: 71, nome: "A+", realizado: 60, meta: 60, pct: 100, prioritaria: false, suppressed: false },
            { id: 72, nome: "B+", realizado: null, meta: null, pct: null, prioritaria: false, suppressed: true },
          ],
        }],
        situacoes: [
          { id: 9, nome: "Gestante", realizado: null, meta: 5, pct: null, suppressed: true },
          { id: 10, nome: "Estudante", realizado: null, meta: null, pct: null, suppressed: true },
        ],
      },
      goals: base.goals,
    }));
    renderManager();
    const card = await screen.findByRole("region", { name: "Metas da campanha" });
    expect(within(card).getByText(/Contagens abaixo de 5 pessoas ficam ocultas/)).toBeInTheDocument();
    expect(within(card).queryByRole("progressbar", { name: /O-/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole("progressbar", { name: /Gestante/ })).not.toBeInTheDocument();
    expect(within(card).getByRole("progressbar", { name: /A\+: 60 de 60/ })).toBeInTheDocument();
    expect(within(card).getAllByLabelText("menos de 5, ocultado para proteger a privacidade").length).toBeGreaterThanOrEqual(3);
    expect(within(card).queryByText(/sem resposta/)).not.toBeInTheDocument();
    expect(within(card).getByText("Sem meta definida:", { exact: false })).toHaveTextContent("B+ <5");
  });

  it("Visão geral: sem nenhuma célula suprimida, a nota de privacidade não aparece", async () => {
    load();
    renderManager();
    const card = await screen.findByRole("region", { name: "Metas da campanha" });
    expect(within(card).queryByText(/Contagens abaixo de 5/)).not.toBeInTheDocument();
  });

  it("Editar metas leva à aba Dados na seção Metas", async () => {
    load();
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Editar metas" }));
    expect(screen.getByRole("tab", { name: /^Dados/ })).toHaveAttribute("aria-selected", "true");
    expect(document.querySelector("[aria-current='step']")).toHaveTextContent("Metas");
    expect(screen.getByRole("heading", { name: "Metas personalizadas" })).toBeInTheDocument();
    expect(screen.getByText("Para que servem as metas")).toBeInTheDocument();
  });

  it("excluir: confirma e volta à lista; 409 HAS_AGENDAS explica e não sai da tela", async () => {
    load();
    const onBack = vi.fn();
    svc.deleteCampanha.mockRejectedValueOnce(new ApiError("tem agendas", 409, "HAS_AGENDAS", undefined, undefined));
    renderManager(onBack);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir campanha Mutirão de Verão" }));
    await confirmWith("Sim, Excluir");
    expect(await screen.findByText(/agendas vinculadas e não pode ser excluída/)).toBeInTheDocument();
    expect(onBack).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));

    svc.deleteCampanha.mockResolvedValueOnce({ success: true });
    fireEvent.click(screen.getByRole("button", { name: "Excluir campanha Mutirão de Verão" }));
    await confirmWith("Sim, Excluir");
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    expect(svc.deleteCampanha).toHaveBeenCalledWith(3);
  });

  it("salva só os campos alterados; mostra sucesso e atualiza o cabeçalho", async () => {
    load();
    svc.updateCampanha.mockResolvedValue(makeCampanha({ name: "Mutirão 2026" }));
    renderManager();
    await openData();
    const name = await screen.findByLabelText(/Nome da campanha/);
    const save = () => screen.getByRole("button", { name: /Salvar dados/ });
    expect(save()).toBeDisabled();
    fireEvent.change(name, { target: { value: "Mutirão 2026" } });
    expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();
    // Editar a campanha já gravada não mexe em slug/código sozinho.
    expect(screen.getByLabelText(/Identificador/)).toHaveValue("mutirao-de-verao");
    fireEvent.click(save());
    await waitFor(() => expect(svc.updateCampanha).toHaveBeenCalledWith(3, { name: "Mutirão 2026" }));
    expect(await screen.findByText("Dados salvos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    await waitFor(() => expect(screen.queryByText("Dados salvos")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Mutirão 2026");
  });

  it("validação local impede o envio; limpar o texto público envia null", async () => {
    load();
    svc.updateCampanha.mockResolvedValue(makeCampanha({ publicText: null }));
    renderManager();
    await openData();
    fireEvent.change(await screen.findByLabelText(/Nome da campanha/), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByText(/Entre 2 e 150 caracteres/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Revise os campos destacados.");
    expect(svc.updateCampanha).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Nome da campanha/), { target: { value: "Mutirão de Verão" } });
    fireEvent.change(screen.getByLabelText(/Texto público/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    await waitFor(() => expect(svc.updateCampanha).toHaveBeenCalledWith(3, { publicText: null }));
  });

  it("mudar o período com agendamentos fora da nova janela: mostra a mensagem do back e marca os campos", async () => {
    load();
    svc.updateCampanha.mockRejectedValue(new ApiError("3 agendamento(s) existente(s) ficariam fora do novo período; reagende ou cancele-os antes", 409, "APPOINTMENTS_OUTSIDE_PERIOD",
      { startsOn: "Há agendamentos fora do período", endsOn: "Há agendamentos fora do período" }));
    renderManager();
    await openData();
    fireEvent.change(await screen.findByLabelText(/^Fim/), { target: { value: "2026-11-15" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/3 agendamento\(s\) existente\(s\)/);
    expect(screen.getByLabelText(/^Fim/)).toHaveAttribute("aria-invalid", "true");
    expect(svc.updateCampanha).toHaveBeenCalledWith(3, { endsOn: "2026-11-15" });
  });

  it("conflito de slug/código vem do servidor por campo", async () => {
    load();
    svc.updateCampanha.mockRejectedValue(new ApiError("Conflito", 409, "CAMPAIGN_CONFLICT", { campaignCode: "Em uso" }));
    renderManager();
    await openData();
    fireEvent.change(await screen.findByLabelText(/Código da campanha/), { target: { value: "outro-1" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByText("Em uso")).toBeInTheDocument();
    expect(svc.updateCampanha).toHaveBeenCalledWith(3, { campaignCode: "OUTRO-1" });
  });

  it("com agendas vinculadas, unidade e serviço ficam travados", async () => {
    load();
    renderManager();
    await openData(/Local/);
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    expect(screen.getByLabelText(/Fuso horário/)).toBeDisabled();
    cleanup();
    load(makeCampanha({ agendas: [] }));
    renderManager();
    await openData(/Local/);
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeEnabled();
    expect(screen.getByLabelText(/Fuso horário/)).toBeEnabled();
  });

  it("voltar com alterações não salvas pede confirmação", async () => {
    load();
    const onBack = vi.fn();
    renderManager(onBack);
    await openData();
    fireEvent.change(await screen.findByLabelText(/Nome da campanha/), { target: { value: "Outro" } });
    fireEvent.click(screen.getByRole("button", { name: /Campanhas/ }));
    expect(onBack).not.toHaveBeenCalled();
    expect(await screen.findByText("Alterações não salvas", { selector: "h2" })).toBeInTheDocument();
    await confirmWith("Continuar sem salvar");
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("erro ao carregar: alerta com nova tentativa", async () => {
    svc.getCampanha.mockRejectedValueOnce(new ApiError("Campanha não encontrada", 404, "NOT_FOUND"));
    renderManager();
    expect(await screen.findByRole("alert")).toHaveTextContent("Campanha não encontrada");
    svc.getCampanha.mockResolvedValue(makeCampanha());
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("heading", { level: 1, name: /Mutirão/ })).toBeInTheDocument();
  });

  it("Duplicar abre o assistente com ?clone=id e Exportar CSV (Visão geral) baixa o arquivo da campanha", async () => {
    const dl = await import("@/lib/downloadFile");
    const spy = vi.spyOn(dl, "downloadText").mockImplementation(() => {});
    load();
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Duplicar campanha Mutirão de Verão" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/nova?clone=3");
    fireEvent.click(await screen.findByRole("button", { name: /Exportar CSV/ }));
    expect(spy.mock.calls[0][1]).toMatch(/^campanha-MUTIRAO-VERAO-\d{8}\.csv$/);
    spy.mockRestore();
  });

  it("Dados > Metas: editar uma opção envia só customGoals (lista completa, com os ids)", async () => {
    load();
    svc.updateCampanha.mockResolvedValue(makeCampanha());
    renderManager();
    await openData(/Metas/);
    fireEvent.change(screen.getByLabelText("Meta de O-"), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    await waitFor(() => expect(svc.updateCampanha).toHaveBeenCalledTimes(1));
    const [id, body] = svc.updateCampanha.mock.calls[0];
    expect(id).toBe(3);
    expect(Object.keys(body)).toEqual(["customGoals"]);
    expect(body.customGoals?.metas[0]).toMatchObject({ id: 7, nome: "Tipo sanguíneo", perguntar: true });
    expect(body.customGoals?.metas[0].opcoes.map((o) => [o.id, o.meta])).toEqual([[70, 50], [71, 60], [72, null]]);
    expect(body.customGoals?.situacoes).toEqual([{ id: 9, nome: "Primeira doação", meta: 50, perguntar: false, perguntaTexto: null }]);
  });

  it("remover o que já tem respostas (409 CUSTOM_GOALS_IN_USE): orienta a desligar 'Perguntar' e marca o campo", async () => {
    load();
    svc.updateCampanha.mockRejectedValue(new ApiError("Há respostas", 409, "CUSTOM_GOALS_IN_USE", { "customGoals.metas.0.opcoes": "Opção com respostas" }, undefined));
    renderManager();
    await openData(/Metas/);
    fireEvent.click(screen.getByRole("button", { name: "Remover opção B+" }));
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/desligue "Perguntar no agendamento"/);
    expect(screen.getByText("Opção com respostas")).toBeInTheDocument();
    expect(document.querySelector("[aria-current='step']")).toHaveTextContent("Metas");
  });

  it("400 em customGoals.metas.0.perguntar (sem consentimento de saúde): mensagem fixa no interruptor, na seção Metas", async () => {
    load();
    svc.updateCampanha.mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { "customGoals.metas.0.perguntar": "Consentimento de saúde ausente" }));
    renderManager();
    await openData(/Metas/);
    fireEvent.change(screen.getByLabelText("Meta de O-"), { target: { value: "50" } });
    await openData(/Identificação/);
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByText("Para perguntar no agendamento é preciso ter o consentimento de saúde publicado em Configurações.")).toBeInTheDocument();
    expect(screen.queryByText("Consentimento de saúde ausente")).not.toBeInTheDocument();
    expect(screen.getByText(/nunca para triagem individual/)).toBeInTheDocument();
  });

  it("erro de campo da meta no servidor abre a seção Metas mesmo estando em outra", async () => {
    load();
    svc.updateCampanha.mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { "customGoals.metas.0.opcoes.1.nome": "Opção repetida" }));
    renderManager();
    await openData(/Metas/);
    fireEvent.change(screen.getByLabelText("Nome da opção 2"), { target: { value: "B+" } });
    await openData(/Identificação/);
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByText("Opção repetida")).toBeInTheDocument();
    expect(document.querySelector("[aria-current='step']")).toHaveTextContent("Metas");
  });

  it("seção Público: 'Ver agendas vinculadas' leva à aba de agendas", async () => {
    load();
    renderManager();
    await openData(/Público/);
    fireEvent.click(screen.getByRole("button", { name: "Ver agendas vinculadas" }));
    expect(screen.getByRole("tab", { name: /Agendas vinculadas/ })).toHaveAttribute("aria-selected", "true");
  });

  describe("seção Público: link de convite", () => {
    const closed = () => makeCampanha({ audienceKind: "FECHADO_PARCEIRO", partner: { id: 5, name: "Igreja Central", active: true } });
    const inviteDto = { enabled: true, url: "https://x.org/convite/mutirao?c=" + "T".repeat(43), shortUrl: null, shortCode: null, rotatedAt: null, partnerName: "Igreja Central", partnerEmailAvailable: true };

    it("público Fechado gravado mostra o cartão; passar para Aberto o esconde e avisa que o link anterior será invalidado", async () => {
      load(closed());
      svc.getCampaignInvite.mockResolvedValue(inviteDto);
      renderManager();
      await openData(/Público/);
      expect(await screen.findByRole("heading", { name: /Link de convite para o parceiro/ })).toBeInTheDocument();
      expect(svc.getCampaignInvite).toHaveBeenCalledWith(3);
      fireEvent.click(screen.getByRole("radio", { name: /Aberto/ }));
      expect(screen.queryByRole("heading", { name: /Link de convite para o parceiro/ })).toBeNull();
      expect(screen.getByText(/o link de convite atual deixa de funcionar/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("radio", { name: /Fechado/ }));
      expect(await screen.findByRole("heading", { name: /Link de convite para o parceiro/ })).toBeInTheDocument();
    });

    it("campanha aberta gravada: sem cartão; marcar Fechado mostra só a nota (o link nasce ao salvar)", async () => {
      load();
      renderManager();
      await openData(/Público/);
      expect(screen.queryByRole("heading", { name: /Link de convite para o parceiro/ })).toBeNull();
      fireEvent.click(screen.getByRole("radio", { name: /Fechado/ }));
      expect(screen.getByText("O link de convite é gerado depois de salvar a campanha com público Fechado.")).toBeInTheDocument();
      expect(svc.getCampaignInvite).not.toHaveBeenCalled();
    });
  });

  it("Descartar alterações volta ao que foi carregado", async () => {
    load();
    renderManager();
    await openData();
    const discard = screen.getByRole("button", { name: "Descartar alterações" });
    expect(discard).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Nome da campanha/), { target: { value: "Outro nome" } });
    expect(discard).toBeEnabled();
    fireEvent.click(discard);
    expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Mutirão de Verão");
    expect(screen.queryByText("Alterações não salvas")).toBeNull();
  });
});
