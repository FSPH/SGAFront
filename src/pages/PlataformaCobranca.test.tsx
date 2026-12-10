import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));

const svc = vi.hoisted(() => ({
  listEmpresas: vi.fn(),
  listModulos: vi.fn(),
  getRegua: vi.fn(),
  reavaliarEmpresa: vi.fn(),
  reconciliarEmpresa: vi.fn(),
  getReguaEmpresa: vi.fn(),
  setReguaEmpresa: vi.fn(),
  deleteReguaEmpresa: vi.fn(),
  updateRegua: vi.fn(),
  estenderTrial: vi.fn(),
  setIsencao: vi.fn(),
  createModulo: vi.fn(),
  updateModulo: vi.fn(),
  toggleModulo: vi.fn(),
  addPreco: vi.fn(),
  sincronizarModulo: vi.fn(),
}));

vi.mock("./cobrancaPlataformaService", () => ({ cobrancaPlataformaService: svc }));

const EMPRESAS = [
  { id: 1, nome: "Alfa", estado: "ATIVA" as const, isenta: false, precoVigenteCentavos: 9900 },
  { id: 2, nome: "Beta", estado: "TRIAL" as const, isenta: false, trialFim: "2026-12-31" },
  { id: 3, nome: "Gama", estado: "SUSPENSA" as const, isenta: false, diasAtraso: 20 },
];

const MODULOS = [
  { id: 1, nome: "Módulo Base", code: "base", is_active: true, precoVigenteCentavos: 4900 },
  { id: 2, nome: "Módulo Pro", code: "pro", is_active: false },
];

const REGUA = { trial_days: 14, dias_aviso: 5, dias_restrita: 10, dias_suspensa: 15, dias_cortada: 30, stale_hours: 48 };

import PlataformaCobrancaPage from "./PlataformaCobranca";

afterEach(() => { cleanup(); });

const at = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="*" element={<PlataformaCobrancaPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("PlataformaCobrancaPage", () => {
  beforeEach(() => {
    svc.listEmpresas.mockResolvedValue(EMPRESAS);
    svc.listModulos.mockResolvedValue(MODULOS);
    svc.getRegua.mockResolvedValue(REGUA);
    svc.getReguaEmpresa.mockResolvedValue({});
    svc.reavaliarEmpresa.mockResolvedValue(undefined);
    svc.reconciliarEmpresa.mockResolvedValue(undefined);
  });

  it("renderiza o título e abas", async () => {
    at();
    expect(screen.getByRole("heading", { level: 1, name: "Cobrança" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Resumo" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Módulos" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Régua" })).toBeInTheDocument();
  });

  it("aba Resumo: exibe MRR e badges de estado após carregamento", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    // MRR = 9900 (só Alfa está ATIVA)
    expect(screen.getByText(/99[,.]00/)).toBeInTheDocument();
    // Contadores
    expect(screen.getByRole("button", { name: /ativa/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /trial/i })).toBeInTheDocument();
  });

  it("aba Resumo: filtrar por estado mostra só as empresas do estado", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    // Clica no badge SUSPENSA
    fireEvent.click(screen.getByRole("button", { name: /suspensa/i }));
    await waitFor(() => {
      expect(screen.getByText("Gama")).toBeInTheDocument();
      expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
    });
  });

  it("aba Resumo: busca por nome filtra a lista", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    fireEvent.change(screen.getByRole("textbox", { name: /buscar empresa/i }), { target: { value: "beta" } });
    await waitFor(() => {
      expect(screen.getByText("Beta")).toBeInTheDocument();
      expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
    });
  });

  it("aba Resumo: botão Reavaliar chama o serviço", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    const btns = screen.getAllByRole("button", { name: /reavaliar alfa/i });
    fireEvent.click(btns[0]);
    await waitFor(() => expect(svc.reavaliarEmpresa).toHaveBeenCalledWith(1));
  });

  it("aba Resumo: botão Reconciliar chama o serviço", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    const btns = screen.getAllByRole("button", { name: /reconciliar alfa/i });
    fireEvent.click(btns[0]);
    await waitFor(() => expect(svc.reconciliarEmpresa).toHaveBeenCalledWith(1));
  });

  it("aba Resumo: clicar em Detalhe abre o painel lateral", async () => {
    at();
    await waitFor(() => expect(screen.getByText("Alfa")).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole("button", { name: /detalhe de alfa/i })[0]);
    await waitFor(() => expect(screen.getByRole("complementary", { name: "Alfa" })).toBeInTheDocument());
  });

  it("aba Módulos: lista módulos após navegar para a aba", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Módulos" }));
    await waitFor(() => expect(screen.getByText("Módulo Base")).toBeInTheDocument());
    expect(screen.getByText("Módulo Pro")).toBeInTheDocument();
    expect(screen.getByText(/49[,.]00/)).toBeInTheDocument();
  });

  it("aba Módulos: botão Novo módulo abre painel", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Módulos" }));
    await waitFor(() => expect(screen.getByText("Módulo Base")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /novo módulo/i }));
    expect(screen.getByRole("complementary", { name: "Novo módulo" })).toBeInTheDocument();
  });

  it("aba Módulos: clicar Editar abre painel de edição do módulo", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Módulos" }));
    await waitFor(() => expect(screen.getByText("Módulo Base")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /editar módulo módulo base/i }));
    expect(screen.getByRole("complementary", { name: /editar: módulo base/i })).toBeInTheDocument();
  });

  it("aba Módulos: formulário de novo módulo gera código automático a partir do nome", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Módulos" }));
    await waitFor(() => screen.getByText("Módulo Base"));
    fireEvent.click(screen.getByRole("button", { name: /novo módulo/i }));
    const nomeInput = screen.getByLabelText(/nome \*/i);
    fireEvent.change(nomeInput, { target: { value: "Meu Módulo" } });
    const codeInput = screen.getByLabelText(/código/i);
    expect((codeInput as HTMLInputElement).value).toBe("meu_modulo");
  });

  it("aba Módulos: botão Ativar/Desativar chama toggleModulo", async () => {
    svc.toggleModulo.mockResolvedValue({ ...MODULOS[0], is_active: false });
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Módulos" }));
    await waitFor(() => screen.getByText("Módulo Base"));
    fireEvent.click(screen.getByRole("button", { name: /desativar módulo módulo base/i }));
    await waitFor(() => expect(svc.toggleModulo).toHaveBeenCalledWith(1, false));
  });

  it("aba Régua: exibe formulário com valores da régua", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Régua" }));
    await waitFor(() => expect(screen.getByRole("form", { name: "Régua global" })).toBeInTheDocument());
    expect((screen.getByLabelText("Dias de trial") as HTMLInputElement).value).toBe("14");
    expect((screen.getByLabelText(/dias → aviso/i) as HTMLInputElement).value).toBe("5");
  });

  it("aba Régua: salvar régua exige motivo", async () => {
    at();
    fireEvent.click(screen.getByRole("tab", { name: "Régua" }));
    await waitFor(() => screen.getByRole("form", { name: "Régua global" }));
    fireEvent.click(screen.getByRole("button", { name: /salvar régua global/i }));
    await waitFor(() => expect(screen.getByText(/motivo é obrigatório/i)).toBeInTheDocument());
    expect(svc.updateRegua).not.toHaveBeenCalled();
  });
});
