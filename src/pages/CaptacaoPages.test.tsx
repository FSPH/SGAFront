import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({ adminService: { getUnits: vi.fn(), getServices: vi.fn() } }));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: { listAgendas: vi.fn(), getAgenda: vi.fn(), updateAgenda: vi.fn(), preview: vi.fn(), getConsentConfig: vi.fn(), getQuestionnaire: vi.fn(), listDayAppointments: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import { makeAgenda, services, units } from "@/components/captacao/testFixtures";
import CaptacaoAgendasPage from "./CaptacaoAgendas";
import CaptacaoWizardPage from "./CaptacaoWizard";
import { AgendaEditRedirect } from "@/components/captacao/AgendaEditRedirect";
import CaptacaoHojePage from "./CaptacaoHoje";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const setup = (path: string) => {
  vi.mocked(adminService.getUnits).mockResolvedValue(units as never);
  vi.mocked(adminService.getServices).mockResolvedValue(services as never);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/captacao/agendas" element={<CaptacaoAgendasPage />} />
        <Route path="/captacao/agendas/:id/configurar" element={<CaptacaoAgendasPage />} />
        <Route path="/captacao/agendas/nova" element={<CaptacaoWizardPage />} />
        <Route path="/captacao/agendas/:id/editar" element={<AgendaEditRedirect />} />
        <Route path="/captacao/hoje" element={<CaptacaoHojePage />} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("páginas da Captação", () => {
  it("/captacao/agendas lista as agendas (Criar agendamento)", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([makeAgenda()]);
    setup("/captacao/agendas");
    expect(screen.getByRole("heading", { level: 1, name: "Criar agendamento" })).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Agendas" })).toBeInTheDocument();
  });

  it("/captacao/agendas/:id/configurar abre o gerenciador da agenda pela URL", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda());
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue({ draft: null, published: null, versions: [] });
    setup("/captacao/agendas/7/configurar");
    expect(await screen.findByRole("tab", { name: /Dados/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Horários/ })).toBeInTheDocument();
    expect(captacaoService.getAgenda).toHaveBeenCalledWith(7);
  });

  it("/captacao/agendas/nova abre o wizard na etapa 1", async () => {
    setup("/captacao/agendas/nova");
    expect(await screen.findByText(/Etapa 1 de 7: Dados gerais/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Nova agenda" })).toBeInTheDocument();
  });

  it("link antigo /captacao/agendas/:id/editar redireciona para a configuração (aba Dados)", async () => {
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(makeAgenda({ status: "DRAFT", name: "Rascunho X" }));
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue({ draft: null, published: null, versions: [] });
    setup("/captacao/agendas/7/editar");
    expect(await screen.findByLabelText("Nome *")).toHaveValue("Rascunho X");
    expect(captacaoService.getAgenda).toHaveBeenCalledWith(7);
    expect(screen.getByRole("tab", { name: /Dados/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText(/Etapa d de 7/)).not.toBeInTheDocument();
  });

  it("/captacao/hoje mostra Agendados do dia", async () => {
    vi.mocked(captacaoService.listDayAppointments).mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 });
    setup("/captacao/hoje");
    expect(await screen.findByText("Nenhum agendamento hoje.")).toBeInTheDocument();
  });

  it("id inválido na URL mostra 'agenda não encontrada' com link de volta, sem chamar a API", async () => {
    setup("/captacao/agendas/abc/editar");
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada.");
    expect(screen.getByRole("link", { name: /Voltar para as agendas/ })).toHaveAttribute("href", "/captacao/agendas");
    expect(captacaoService.getAgenda).not.toHaveBeenCalled();
    cleanup();
    setup("/captacao/agendas/0/configurar");
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada.");
    expect(captacaoService.getAgenda).not.toHaveBeenCalled();
  });
});
