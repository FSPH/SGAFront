import { describe, it, expect, vi, beforeEach } from "vitest";
import { cobrancaPlataformaService } from "./cobrancaPlataformaService";

// Mock apiClient
vi.mock("@/lib/apiClient", () => ({
  apiClient: vi.fn(),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
  },
}));

import { apiClient } from "@/lib/apiClient";
const mockApi = vi.mocked(apiClient);

// Helpers para gerar dados no formato que o backend retorna (camelCase)
const backendConta = (overrides = {}) => ({
  empresaId: 1,
  empresaNome: "Alfa",
  empresaSlug: "alfa",
  empresaAtiva: true,
  exempt: false,
  exemptReason: null,
  trialEndsAt: null,
  accessState: "ATIVA",
  accessStateSince: "2026-12-01T00:00:00Z",
  nextReviewAt: null,
  factsVerifiedAt: null,
  entitlementsVersion: 1,
  ...overrides,
});

const backendModulo = (overrides = {}) => ({
  id: 1,
  code: "base",
  nome: "Base",
  descricao: null,
  permissionModules: [],
  ativo: true,
  ordem: 1,
  stripeSincronizado: true,
  stripeSyncError: null,
  precoAtual: { amountCents: 9900 },
  ...overrides,
});

beforeEach(() => { vi.clearAllMocks(); });

describe("cobrancaPlataformaService", () => {
  describe("listEmpresas", () => {
    it("retorna lista de empresas mapeada do backend", async () => {
      mockApi.mockResolvedValueOnce({ items: [backendConta()] });
      const result = await cobrancaPlataformaService.listEmpresas();
      expect(result[0].id).toBe(1);
      expect(result[0].nome).toBe("Alfa");
      expect(result[0].estado).toBe("ATIVA");
      expect(result[0].isenta).toBe(false);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/empresas");
    });
  });

  describe("reavaliarEmpresa", () => {
    it("chama POST no endpoint correto", async () => {
      mockApi.mockResolvedValueOnce({});
      await cobrancaPlataformaService.reavaliarEmpresa(42);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/empresas/42/reavaliar", { method: "POST" });
    });
  });

  describe("reconciliarEmpresa", () => {
    it("chama POST no endpoint correto", async () => {
      mockApi.mockResolvedValueOnce({});
      await cobrancaPlataformaService.reconciliarEmpresa(7);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/empresas/7/reconciliar", { method: "POST" });
    });
  });

  describe("estenderTrial", () => {
    it("chama PUT com trialFim e retorna empresa mapeada", async () => {
      mockApi.mockResolvedValueOnce(backendConta({ accessState: "TRIAL", trialEndsAt: "2026-12-31T00:00:00Z" }));
      const result = await cobrancaPlataformaService.estenderTrial(1, "2026-12-31");
      expect(result.estado).toBe("TRIAL");
      expect(result.trialFim).toBe("2026-12-31T00:00:00Z");
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/1/trial",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("setIsencao", () => {
    it("chama PUT com isenta=true e motivo", async () => {
      mockApi.mockResolvedValueOnce(backendConta({ exempt: true, exemptReason: "Parceiro", accessState: "ISENTA" }));
      const result = await cobrancaPlataformaService.setIsencao(1, true, "Parceiro");
      expect(result.isenta).toBe(true);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/1/isencao",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("listModulos", () => {
    it("retorna lista de módulos mapeada do backend", async () => {
      mockApi.mockResolvedValueOnce({ items: [backendModulo()] });
      const result = await cobrancaPlataformaService.listModulos();
      expect(result[0].id).toBe(1);
      expect(result[0].nome).toBe("Base");
      expect(result[0].is_active).toBe(true);
      expect(result[0].precoVigenteCentavos).toBe(9900);
    });
  });

  describe("createModulo", () => {
    it("chama POST com payload correto", async () => {
      mockApi.mockResolvedValueOnce(backendModulo({ id: 2, code: "pro", nome: "Pro" }));
      const result = await cobrancaPlataformaService.createModulo({ nome: "Pro", code: "pro" });
      expect(result.id).toBe(2);
      expect(result.nome).toBe("Pro");
      expect(result.is_active).toBe(true);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/modulos", expect.objectContaining({ method: "POST" }));
    });
  });

  describe("toggleModulo", () => {
    it("chama PUT com is_active=false para desativar", async () => {
      mockApi.mockResolvedValueOnce(backendModulo({ ativo: false }));
      const result = await cobrancaPlataformaService.toggleModulo(1, false);
      expect(result.is_active).toBe(false);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/modulos/1", expect.objectContaining({ method: "PUT" }));
    });
  });

  describe("addPreco", () => {
    it("chama POST com valorCentavos e motivo", async () => {
      mockApi.mockResolvedValueOnce(backendModulo({ precoAtual: { amountCents: 14900 } }));
      const result = await cobrancaPlataformaService.addPreco(1, { valorCentavos: 14900, motivo: "Reajuste" });
      expect(result.precoVigenteCentavos).toBe(14900);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/modulos/1/precos",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  describe("sincronizarModulo", () => {
    it("chama POST no endpoint de sincronização", async () => {
      mockApi.mockResolvedValueOnce(backendModulo());
      await cobrancaPlataformaService.sincronizarModulo(1);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/modulos/1/sincronizar",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  describe("getRegua", () => {
    it("retorna configuração da régua global", async () => {
      // Backend retorna camelCase; o serviço mapeia para snake_case
      mockApi.mockResolvedValueOnce({ trialDays: 14, diasAviso: 5, diasRestrita: 10, diasSuspensa: 15, diasCortada: 30, staleHours: 48 });
      const result = await cobrancaPlataformaService.getRegua();
      expect(result.trial_days).toBe(14);
      expect(result.dias_aviso).toBe(5);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/regua");
    });
  });

  describe("updateRegua", () => {
    it("chama PUT com motivo obrigatório", async () => {
      mockApi.mockResolvedValueOnce({ trialDays: 14, diasAviso: 5, diasRestrita: 10, diasSuspensa: 15, diasCortada: 30, staleHours: 48 });
      await cobrancaPlataformaService.updateRegua({ trial_days: 14, dias_aviso: 5, dias_restrita: 10, dias_suspensa: 15, dias_cortada: 30, stale_hours: 48, motivo: "Ajuste anual" });
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/regua",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("getReguaEmpresa", () => {
    it("retorna override da régua da empresa sem defaults", async () => {
      // Backend retorna só os campos com override (camelCase); front recebe só esses
      mockApi.mockResolvedValueOnce({ diasAviso: 3 });
      const result = await cobrancaPlataformaService.getReguaEmpresa(5);
      expect(result).toEqual({ dias_aviso: 3 });
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/empresas/5/regua");
    });
  });

  describe("setReguaEmpresa", () => {
    it("chama PUT para override de empresa", async () => {
      mockApi.mockResolvedValueOnce({ diasAviso: 3 });
      await cobrancaPlataformaService.setReguaEmpresa(5, { dias_aviso: 3, motivo: "Especial" });
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/5/regua",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("deleteReguaEmpresa", () => {
    it("chama DELETE para remover override", async () => {
      mockApi.mockResolvedValueOnce({});
      await cobrancaPlataformaService.deleteReguaEmpresa(5);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/5/regua",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
  });
});
