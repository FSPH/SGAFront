import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({ adminService: { getUnits: vi.fn(), getServices: vi.fn() } }));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: {
    listCampanhas: vi.fn(), getCampanha: vi.fn(), createCampanha: vi.fn(), createCampanhaAgenda: vi.fn(), createAgenda: vi.fn(),
    updateAgenda: vi.fn(), getAgenda: vi.fn(), getQuestionnaire: vi.fn(), preview: vi.fn(), getConsentConfig: vi.fn(),
  },
}));

import { ApiError } from "@/lib/apiClient";
import { adminService } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { makeAgenda, services, units } from "@/components/captacao/testFixtures";
import { makeCampanha, makeListItem } from "@/components/captacao/campanha/testFixtures";
import CaptacaoCampanhasPage from "./CaptacaoCampanhas";
import CaptacaoCampanhaWizardPage from "./CaptacaoCampanhaWizard";
import CaptacaoCampanhaAgendaPage from "./CaptacaoCampanhaAgenda";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
  vi.mocked(adminService.getUnits).mockResolvedValue(units as never);
  vi.mocked(adminService.getServices).mockResolvedValue(services as never);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); sessionStorage.clear(); });

const svc = vi.mocked(captacaoService);
const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const setup = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/captacao/campanhas" element={<CaptacaoCampanhasPage />} />
        <Route path="/captacao/campanhas/nova" element={<CaptacaoCampanhaWizardPage />} />
        <Route path="/captacao/campanhas/:id" element={<CaptacaoCampanhasPage />} />
        <Route path="/captacao/campanhas/:id/agenda/nova" element={<CaptacaoCampanhaAgendaPage />} />
        <Route path="/captacao/agendas/:id/configurar" element={<p>configuração da agenda</p>} />
      </Routes>
    </MemoryRouter>,
  );
const where = () => screen.getByTestId("where").textContent;

describe("páginas das campanhas", () => {
  it("/captacao/campanhas lista as campanhas", async () => {
    svc.listCampanhas.mockResolvedValue({ items: [makeListItem()], total: 1, page: 1, limit: 12 });
    setup("/captacao/campanhas");
    expect(screen.getByRole("heading", { level: 1, name: "Campanhas de captação" })).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Campanhas" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Gerenciar campanha Mutirão de Verão" }));
    expect(where()).toBe("/captacao/campanhas/3");
  });

  it("/captacao/campanhas/:id abre a gestão pela URL; id inválido mostra 'não encontrada'", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha());
    setup("/captacao/campanhas/3");
    expect(await screen.findByRole("tab", { name: /Visão geral/ })).toHaveAttribute("aria-selected", "true");
    expect(svc.getCampanha).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByRole("button", { name: /Campanhas/ }));
    expect(where()).toBe("/captacao/campanhas");
    cleanup();
    setup("/captacao/campanhas/abc");
    expect(await screen.findByText("Campanha não encontrada.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voltar para as campanhas/ })).toHaveAttribute("href", "/captacao/campanhas");
  });

  it("falha ao carregar unidades/serviços mostra o erro em vez da lista", async () => {
    vi.mocked(adminService.getUnits).mockRejectedValue(new Error("catálogo fora do ar"));
    setup("/captacao/campanhas");
    expect(await screen.findByRole("alert")).toHaveTextContent("catálogo fora do ar");
  });

  it("/captacao/campanhas/nova abre o assistente na etapa 1 e Cancelar volta à lista", async () => {
    setup("/captacao/campanhas/nova");
    expect(await screen.findByText(/Etapa 1 de 8: Identificação/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Nova campanha" })).toBeInTheDocument();
    svc.listCampanhas.mockResolvedValue({ items: [], total: 0, page: 1, limit: 12 });
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(where()).toBe("/captacao/campanhas");
  });
});

describe("/captacao/campanhas/:id/agenda/nova (gerar agenda da campanha)", () => {
  const draft = makeAgenda({ id: 55, status: "DRAFT", campanhaId: 3, regras: [], bloqueios: [] });
  const advance = () => fireEvent.click(screen.getByRole("button", { name: /Avançar|Salvar rascunho e continuar/ }));

  it("abre o assistente de agenda pré-preenchido pela campanha, com unidade/serviço travados e a faixa de oferta", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha());
    setup("/captacao/campanhas/3/agenda/nova");
    expect(await screen.findByText(/Etapa 1 de 7: Dados gerais/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nome *")).toHaveValue("Mutirão de Verão");
    expect(screen.getByLabelText(/Endereço público/)).toHaveValue("mutirao-de-verao");
    expect(screen.getByLabelText("Descrição")).toHaveValue("Coleta em praça pública.");
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/No ar/);
    expect(screen.getByRole("heading", { level: 1, name: "Nova agenda da campanha" })).toBeInTheDocument();
  });

  it("campanha ativa que ainda não começou: a faixa avisa que as agendas ficam fechadas", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha({ startsOn: "2026-12-01", endsOn: "2026-12-31" }));
    setup("/captacao/campanhas/3/agenda/nova");
    expect(await screen.findByRole("status")).toHaveTextContent(/ainda não iniciada.*fechadas ao público/);
  });

  it("cria o rascunho vinculado (POST /campanhas/:id/agenda), segue o fluxo normal e abre a configuração da agenda", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha());
    svc.createCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: draft });
    svc.updateAgenda.mockResolvedValue(draft);
    svc.getQuestionnaire.mockResolvedValue({ draft: null, published: null, versions: [] });
    svc.preview.mockResolvedValue({ from: "2026-11-10", to: "2026-11-17", timezone: "America/Sao_Paulo", days: [] } as never);
    setup("/captacao/campanhas/3/agenda/nova");
    await screen.findByText(/Etapa 1 de 7/);
    advance(); // Dados gerais -> Capacidade
    await screen.findByText(/Etapa 2 de 7/);
    advance(); // cria o rascunho vinculado
    await screen.findByText(/Etapa 3 de 7: Horários/);
    expect(svc.createCampanhaAgenda).toHaveBeenCalledTimes(1);
    expect(svc.createCampanhaAgenda.mock.calls[0][0]).toBe(3);
    expect(svc.createCampanhaAgenda.mock.calls[0][1]).toMatchObject({ unitId: 1, serviceId: 10, status: "DRAFT", slug: "mutirao-de-verao", name: "Mutirão de Verão" });
    expect(svc.createAgenda).not.toHaveBeenCalled();
    advance(); await screen.findByText(/Etapa 4 de 7/);
    advance(); await screen.findByText(/Etapa 5 de 7/);
    advance(); await screen.findByText(/Etapa 6 de 7/);
    advance(); await screen.findByText(/Etapa 7 de 7: Revisão/);
    // As gravações seguintes são da agenda já criada (PUT /agendas/:id), como no wizard normal.
    expect(svc.updateAgenda).toHaveBeenCalledWith(55, expect.objectContaining({ status: "DRAFT" }));
    fireEvent.click(screen.getByRole("button", { name: /Criar agenda/ }));
    await waitFor(() => expect(where()).toBe("/captacao/agendas/55/configurar"), { timeout: 3000 });
  });

  it("campanha encerrada/cancelada não gera agenda", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha({ effectiveStatus: "ENDED" }));
    setup("/captacao/campanhas/3/agenda/nova");
    expect(await screen.findByText(/encerrada ou cancelada e não gera novas agendas/)).toBeInTheDocument();
    expect(screen.queryByText(/Etapa 1 de 7/)).not.toBeInTheDocument();
  });

  it("erro ao carregar a campanha permite tentar de novo; 'Voltar à campanha' navega", async () => {
    svc.getCampanha.mockRejectedValueOnce(new ApiError("Campanha não encontrada", 404, "NOT_FOUND"));
    setup("/captacao/campanhas/3/agenda/nova");
    expect(await screen.findByRole("alert")).toHaveTextContent("Campanha não encontrada");
    svc.getCampanha.mockResolvedValue(makeCampanha());
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    await screen.findByText(/Etapa 1 de 7/);
    svc.getCampanha.mockResolvedValue(makeCampanha());
    fireEvent.click(screen.getByRole("button", { name: /Voltar à campanha/ }));
    expect(where()).toBe("/captacao/campanhas/3");
  });

  it("id inválido mostra 'não encontrada'", async () => {
    setup("/captacao/campanhas/abc/agenda/nova");
    expect(await screen.findByText("Campanha não encontrada.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Voltar para as campanhas/ })).toHaveAttribute("href", "/captacao/campanhas");
    expect(svc.getCampanha).not.toHaveBeenCalled();
  });

  it("/captacao/campanhas/nova?clone=3 abre o assistente com a cópia e o aviso de período, sem banner de rascunho", async () => {
    svc.getCampanha.mockResolvedValue(makeCampanha());
    setup("/captacao/campanhas/nova?clone=3");
    expect(await screen.findByText(/Cópia de “Mutirão de Verão”: informe o período/)).toBeInTheDocument();
    expect(svc.getCampanha).toHaveBeenCalledWith(3);
    expect(screen.getByLabelText(/Nome da campanha/)).toHaveValue("Cópia de Mutirão de Verão");
    expect(screen.queryByRole("region", { name: "Rascunho salvo" })).not.toBeInTheDocument();
    expect(svc.createCampanha).not.toHaveBeenCalled();
  });

  it("clone com id inválido ou falha de carregamento mostra erro", async () => {
    setup("/captacao/campanhas/nova?clone=abc");
    expect(await screen.findByRole("alert")).toHaveTextContent("Campanha de origem inválida.");
    cleanup();
    svc.getCampanha.mockRejectedValue(new Error("fora do ar"));
    setup("/captacao/campanhas/nova?clone=9");
    expect(await screen.findByRole("alert")).toHaveTextContent(/fora do ar|origem/);
  });
});
