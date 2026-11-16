import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getCampanha: vi.fn(), updateCampanha: vi.fn(), setCampanhaStatus: vi.fn(), deleteCampanha: vi.fn(), listAgendas: vi.fn(), linkCampanhaAgenda: vi.fn(), unlinkCampanhaAgenda: vi.fn() },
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
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

const svc = vi.mocked(captacaoService);
const load = (c = makeCampanha()) => svc.getCampanha.mockResolvedValue(c);
const renderManager = (onBack = vi.fn()) => render(<CampanhaManager campanhaId={3} units={units} services={services} onBack={onBack} />);
// Radix Tabs ativa no mouseDown (não no click).
const openTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name, hidden: true }), { button: 0, ctrlKey: false });
const confirmWith = async (label: RegExp | string) => fireEvent.click(await screen.findByRole("button", { name: label }));

describe("CampanhaManager", () => {
  it("abre na aba Dados com cabeçalho, status efetivo, faixa de oferta e abas", async () => {
    load();
    renderManager();
    expect(await screen.findByRole("heading", { level: 3, name: /Mutirão de Verão/ })).toHaveTextContent("Ativa");
    expect(screen.getByText(/MUTIRAO-VERAO/)).toBeInTheDocument();
    expect(screen.getByText(/Hemocentro · Coleta/)).toBeInTheDocument();
    expect(screen.getByText(/Período: 01\/11\/2026 a 30\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/No ar/);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Dados", "Agendas vinculadas (1)", "Indicadores"]);
    expect(screen.getByRole("tab", { name: /Dados/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Mutirão de Verão");
    expect(screen.getByLabelText("CEP")).toHaveValue("01001-000");
    expect(screen.getByLabelText(/Abertura das inscrições/)).toHaveValue("2026-11-01");
    expect(screen.getByLabelText(/Horário: abertura das inscrições/)).toHaveValue("08:00");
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
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Ativa");
    // Depois de ativa, as ações passam a ser pausar/encerrar/cancelar.
    expect(screen.getByRole("button", { name: "Pausar" })).toBeInTheDocument();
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
    for (const name of ["Ativar", "Pausar", "Encerrar", "Cancelar campanha", "Retomar"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    openTab(/Agendas vinculadas/);
    expect(await screen.findByRole("button", { name: /Gerar agenda/ })).toBeDisabled();
    expect(screen.getByText(/não geram nem recebem agendas/)).toBeInTheDocument();
  });

  it("aba Agendas vinculadas: lista, configura e gera agenda pela rota da campanha", async () => {
    load();
    renderManager();
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    const list = await screen.findByRole("list", { name: "Agendas vinculadas" });
    expect(within(list).getByText("Mutirão de Verão - Agenda")).toBeInTheDocument();
    expect(within(list).getByText("Rascunho")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: /Configurar agenda/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/agendas/21/configurar");
    fireEvent.click(screen.getByRole("button", { name: /Gerar agenda/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/3/agenda/nova");
  });

  it("encerrada: Vincular agenda existente fica desabilitado", async () => {
    load(makeCampanha({ effectiveStatus: "CANCELLED" }));
    renderManager();
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    expect(await screen.findByRole("button", { name: /Vincular agenda existente/ })).toBeDisabled();
  });

  it("vincular agenda existente: abre o diálogo, vincula e recarrega a campanha", async () => {
    load();
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 7, name: "Agenda avulsa", status: "DRAFT", unitId: 1, serviceId: 10 })]);
    svc.linkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 7, name: "Agenda avulsa", campanhaId: 3 }) });
    renderManager();
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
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
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
    openTab(/Agendas vinculadas/);
    expect(await screen.findByText(/Nenhuma agenda vinculada ainda/)).toBeInTheDocument();
  });

  it("aba Indicadores: contagens, barras de meta e meta por tipo sanguíneo (orientação)", async () => {
    load();
    renderManager();
    await screen.findByRole("heading", { level: 3, name: /Mutirão/ });
    openTab(/Indicadores/);
    expect(await screen.findByRole("progressbar", { name: /Doadores \(compareceram x meta\): 150 de 300 \(50%\)/ })).toBeInTheDocument();
    // só o progresso de doadores é exibido (a meta de agendamentos saiu da UI)
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.queryByRole("progressbar", { name: /Agendamentos/ })).not.toBeInTheDocument();
    const counts = screen.getByLabelText("Contagens");
    expect(within(counts).getByText("Compareceram").nextElementSibling).toHaveTextContent("150");
    expect(screen.getByText(/Orientação para a equipe: não reserva vagas por tipo/)).toBeInTheDocument();
    expect(screen.getByText(/Metas são só indicadores/)).toBeInTheDocument();
    svc.getCampanha.mockResolvedValue(makeCampanha({ id: 3, name: "Atualizada" }));
    fireEvent.click(screen.getByRole("button", { name: /Atualizar/ }));
    expect(await screen.findByRole("heading", { level: 3, name: /Atualizada/ })).toBeInTheDocument();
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
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Mutirão 2026");
  });

  it("validação local impede o envio; limpar o texto público envia null", async () => {
    load();
    svc.updateCampanha.mockResolvedValue(makeCampanha({ publicText: null }));
    renderManager();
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
    fireEvent.change(await screen.findByLabelText(/Código da campanha/), { target: { value: "outro-1" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar dados/ }));
    expect(await screen.findByText("Em uso")).toBeInTheDocument();
    expect(svc.updateCampanha).toHaveBeenCalledWith(3, { campaignCode: "OUTRO-1" });
  });

  it("com agendas vinculadas, unidade e serviço ficam travados", async () => {
    load();
    renderManager();
    await screen.findByLabelText(/Nome da campanha/);
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    expect(screen.getByLabelText(/Fuso horário/)).toBeDisabled();
    cleanup();
    load(makeCampanha({ agendas: [] }));
    renderManager();
    await screen.findByLabelText(/Nome da campanha/);
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeEnabled();
    expect(screen.getByLabelText(/Fuso horário/)).toBeEnabled();
  });

  it("voltar com alterações não salvas pede confirmação", async () => {
    load();
    const onBack = vi.fn();
    renderManager(onBack);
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
    expect(await screen.findByRole("heading", { level: 3, name: /Mutirão/ })).toBeInTheDocument();
  });

  it("Duplicar abre o assistente com ?clone=id e Exportar CSV (Indicadores) baixa o arquivo da campanha", async () => {
    const dl = await import("@/lib/downloadFile");
    const spy = vi.spyOn(dl, "downloadText").mockImplementation(() => {});
    load();
    renderManager();
    fireEvent.click(await screen.findByRole("button", { name: "Duplicar campanha Mutirão de Verão" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/nova?clone=3");
    openTab(/Indicadores/);
    fireEvent.click(await screen.findByRole("button", { name: /Exportar CSV/ }));
    expect(spy.mock.calls[0][1]).toMatch(/^campanha-MUTIRAO-VERAO-\d{8}\.csv$/);
    spy.mockRestore();
  });
});
