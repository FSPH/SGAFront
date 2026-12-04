import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({
  adminService: { updateSettings: vi.fn() },
}));
vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getConsentConfig: vi.fn(), updateConsentConfig: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { ApiError } from "@/lib/apiClient";
import { captacaoService } from "@/services/captacaoService";
import { makeConsent } from "@/components/captacao/testFixtures";
import { AdminSettings } from "./AdminSettings";

const settings = {
  default_max_operators: 1,
  occupancy_timeout_s: 90,
  idle_timeout_s: 600,
  idle_warning_s: 540,
  heartbeat_interval_s: 15,
  updated_at: null,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe("AdminSettings", () => {
  it("mostra erro por campo na validação client-side e não chama a API", () => {
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Operadores por sala/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(screen.getByText(/Deve estar entre 1 e 50/)).toBeInTheDocument();
    expect(adminService.updateSettings).not.toHaveBeenCalled();
  });

  it("envia PUT parcial apenas com o que mudou e notifica onSaved", async () => {
    const saved = { ...settings, idle_timeout_s: 0, idle_warning_s: 0 };
    vi.mocked(adminService.updateSettings).mockResolvedValue(saved);
    const onSaved = vi.fn();
    render(<AdminSettings settings={settings} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText(/Aviso de inatividade/), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText(/Timeout de inatividade/), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(adminService.updateSettings).toHaveBeenCalledWith({ idle_timeout_s: 0, idle_warning_s: 0 });
  });

  it("exibe os erros por campo devolvidos pelo backend (400)", async () => {
    vi.mocked(adminService.updateSettings).mockRejectedValue(
      new ApiError("Dados inválidos", 400, undefined, { occupancy_timeout_s: "Valor não permitido pelo servidor" }),
    );
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Timeout de ocupação/), { target: { value: "120" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));
    expect(await screen.findByText("Valor não permitido pelo servidor")).toBeInTheDocument();
  });

  it("administrador vê a aba Consentimento da captação com os textos globais", async () => {
    sessionStorage.setItem("_nav_m", JSON.stringify(["/admin"]));
    vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent());
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    // Abre na aba de ocupação; o consentimento está na outra aba (só para administrador).
    expect(screen.getByLabelText(/Operadores por sala/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Aviso de privacidade")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Consentimento da captação" }));
    expect(await screen.findByRole("heading", { name: /Consentimento da captação/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Aviso de privacidade")).toBeInTheDocument();
    expect(screen.getByLabelText("Consentimento de dados de saúde")).toBeInTheDocument();
    expect(screen.getByLabelText("Consentimento do responsável legal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Ocupação das salas" }));
    expect(screen.getByLabelText(/Operadores por sala/)).toBeInTheDocument();
  });

  it("administrador (/administrador no barramento) também vê a seção", async () => {
    sessionStorage.setItem("_nav_m", JSON.stringify(["/administrador"]));
    vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent());
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Consentimento da captação" }));
    expect(await screen.findByRole("heading", { name: /Consentimento da captação/ })).toBeInTheDocument();
  });

  it.each([
    ["só Captação (gestão)", ["/captacao"]],
    ["só Captação (atendimento)", ["/captacao/atendimento"]],
    ["sub-rota de admin sem ser administrador", ["/admin/totems"]],
    ["sem permissões", []],
  ])("%s: não vê a seção de consentimento e nada é chamado (a rota do back é só-admin)", async (_nome, perms) => {
    sessionStorage.setItem("_nav_m", JSON.stringify(perms));
    render(<AdminSettings settings={settings} onSaved={vi.fn()} />);
    expect(screen.getByLabelText(/Operadores por sala/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Consentimento/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Consentimento/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Carregando consentimento/)).not.toBeInTheDocument();
    expect(captacaoService.getConsentConfig).not.toHaveBeenCalled();
  });

  it("mostra carregando enquanto as configurações não chegam", () => {
    render(<AdminSettings settings={null} onSaved={vi.fn()} />);
    expect(screen.getByText(/Carregando/)).toBeInTheDocument();
  });
});
