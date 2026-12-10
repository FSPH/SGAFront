import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock("@/pages/assinaturaService", () => ({
  assinaturaService: {
    getAssinatura: vi.fn(),
    getFaturas: vi.fn(),
    getModulos: vi.fn(),
    postCheckout: vi.fn(),
    postPortal: vi.fn(),
    previewModulos: vi.fn(),
    updateModulos: vi.fn(),
  },
}));

vi.mock("@/lib/billingState", () => ({
  getBillingState: vi.fn().mockReturnValue(null),
  subscribeBillingState: vi.fn().mockReturnValue(() => {}),
}));

vi.mock("@/utils/routePermissions", () => ({
  hasRoutePermission: vi.fn().mockReturnValue(false),
  readPermissions: vi.fn().mockReturnValue([]),
}));

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => null }));
vi.mock("@/components/layout/TopProgressBar", () => ({ TopProgressBar: () => null }));
vi.mock("@/components/layout/PageHeader", () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

import { assinaturaService } from "@/pages/assinaturaService";
import AdminAssinaturaPage from "./AdminAssinatura";

const mockService = vi.mocked(assinaturaService);

const estadoAtiva = {
  estado: "ATIVA" as const,
  trial: false,
  modulos: [
    { code: "mod_a", nome: "Módulo A", precoCentavos: 5000 },
    { code: "mod_b", nome: "Módulo B", precoCentavos: 3000 },
  ],
  temAssinatura: true,
};

const faturasData = [
  { id: "inv_1", data: "2026-11-01T00:00:00Z", valorCentavos: 8000, status: "pago" as const, url: "https://stripe.com/inv_1" },
  { id: "inv_2", data: "2026-10-01T00:00:00Z", valorCentavos: 8000, status: "pendente" as const },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminAssinaturaPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  mockService.getAssinatura.mockResolvedValue(estadoAtiva);
  mockService.getFaturas.mockResolvedValue(faturasData);
  mockService.getModulos.mockResolvedValue([
    { code: "mod_a", nome: "Módulo A", precoCentavos: 5000, is_active: true },
    { code: "mod_b", nome: "Módulo B", precoCentavos: 3000, is_active: true },
  ]);
});

afterEach(() => {
  vi.clearAllMocks();
  cleanup();
});

// ── Testes ────────────────────────────────────────────────────────────────────

describe("AdminAssinaturaPage: estado atual", () => {
  it("renderiza badge de estado ATIVA", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Ativa")).toBeInTheDocument());
  });

  it("renderiza estado TRIAL com data de fim", async () => {
    mockService.getAssinatura.mockResolvedValue({
      ...estadoAtiva,
      estado: "TRIAL" as const,
      trial: true,
      trialFim: "2026-12-31T00:00:00Z",
      temAssinatura: false,
    });
    renderPage();
    await waitFor(() => {
      expect(screen.getByText("Trial")).toBeInTheDocument();
      expect(screen.getByText(/trial até/i)).toBeInTheDocument();
    });
  });

  it("renderiza banner de aviso para estado AVISO com diasAtraso", async () => {
    mockService.getAssinatura.mockResolvedValue({
      ...estadoAtiva,
      estado: "AVISO" as const,
      diasAtraso: 5,
      bannerMensagem: "Pagamento em atraso.",
    });
    renderPage();
    await waitFor(() => {
      const section = screen.getByRole("region", { name: "Estado atual" });
      expect(within(section).getByText("Pagamento em atraso.")).toBeInTheDocument();
      expect(within(section).getByText(/5.*dias em atraso/i)).toBeInTheDocument();
    });
  });

  it("não renderiza banner interno de aviso para estado ATIVA", async () => {
    renderPage();
    // Aguarda o carregamento dos dados (badge de estado aparece)
    await waitFor(() => expect(screen.getByText("Ativa")).toBeInTheDocument());
    // Não deve haver role=alert na seção de estado
    const section = screen.getByRole("region", { name: "Estado atual" });
    expect(within(section).queryByRole("alert")).toBeNull();
  });
});

describe("AdminAssinaturaPage: lista de módulos", () => {
  it("lista os módulos contratados na seção correta", async () => {
    renderPage();
    await waitFor(() => {
      const section = screen.getByRole("region", { name: "Módulos contratados" });
      expect(within(section).getByText("Módulo A")).toBeInTheDocument();
      expect(within(section).getByText("Módulo B")).toBeInTheDocument();
    });
  });

  it("mostra mensagem quando não há módulos", async () => {
    mockService.getAssinatura.mockResolvedValue({ ...estadoAtiva, modulos: [] });
    renderPage();
    await waitFor(() => expect(screen.getByText(/nenhum módulo/i)).toBeInTheDocument());
  });
});

describe("AdminAssinaturaPage: lista de faturas", () => {
  it("renderiza faturas com status e link", async () => {
    renderPage();
    await waitFor(() => {
      const section = screen.getByRole("region", { name: "Faturas" });
      expect(within(section).getByText("Pago")).toBeInTheDocument();
      expect(within(section).getByText("Pendente")).toBeInTheDocument();
      const link = within(section).getByRole("link", { name: /ver fatura/i });
      expect(link).toHaveAttribute("href", "https://stripe.com/inv_1");
    });
  });

  it("mostra mensagem quando não há faturas", async () => {
    mockService.getFaturas.mockResolvedValue([]);
    renderPage();
    await waitFor(() => expect(screen.getByText(/nenhuma fatura/i)).toBeInTheDocument());
  });
});

describe("AdminAssinaturaPage: painel de módulos", () => {
  it("abre o painel ao clicar em Gerenciar plano", async () => {
    renderPage();
    const btn = await screen.findByRole("button", { name: /gerenciar plano/i });
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByText(/módulos disponíveis/i)).toBeInTheDocument());
  });

  it("chama updateModulos ao confirmar (empresa com assinatura)", async () => {
    mockService.updateModulos.mockResolvedValue(undefined);
    renderPage();
    const btn = await screen.findByRole("button", { name: /gerenciar plano/i });
    fireEvent.click(btn);
    const confirmar = await screen.findByRole("button", { name: /confirmar/i });
    fireEvent.click(confirmar);
    await waitFor(() => expect(mockService.updateModulos).toHaveBeenCalled());
  });

  it("chama previewModulos ao clicar em Ver prévia", async () => {
    mockService.previewModulos.mockResolvedValue({
      cobrancaImediataCentavos: 1500,
      novoMensalCentavos: 8000,
    });
    renderPage();
    const btn = await screen.findByRole("button", { name: /gerenciar plano/i });
    fireEvent.click(btn);
    const previa = await screen.findByRole("button", { name: /ver prévia/i });
    fireEvent.click(previa);
    await waitFor(() => {
      expect(mockService.previewModulos).toHaveBeenCalled();
      expect(screen.getByText(/cobrança imediata/i)).toBeInTheDocument();
    });
  });

  it("chama postCheckout quando não há assinatura e há módulo selecionado", async () => {
    mockService.getAssinatura.mockResolvedValue({ ...estadoAtiva, temAssinatura: false, modulos: [] });
    mockService.postCheckout.mockResolvedValue({ url: "https://checkout.stripe.com/xxx" });

    // Substituir location.href para evitar que jsdom redirecione
    const originalHref = Object.getOwnPropertyDescriptor(window, "location");
    Object.defineProperty(window, "location", { value: { href: "" }, writable: true, configurable: true });

    renderPage();
    const btn = await screen.findByRole("button", { name: /gerenciar plano/i });
    fireEvent.click(btn);
    // Aguarda o catálogo carregar e seleciona um módulo
    const checkboxes = await screen.findAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);
    const confirmar = await screen.findByRole("button", { name: /confirmar/i });
    fireEvent.click(confirmar);
    await waitFor(() => expect(mockService.postCheckout).toHaveBeenCalled());

    // Restaurar
    if (originalHref) Object.defineProperty(window, "location", originalHref);
  });
});
