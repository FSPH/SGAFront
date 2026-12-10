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

beforeEach(() => { vi.clearAllMocks(); });

describe("cobrancaPlataformaService", () => {
  describe("listEmpresas", () => {
    it("retorna lista de empresas", async () => {
      const items = [{ id: 1, nome: "Alfa", estado: "ATIVA", isenta: false }];
      mockApi.mockResolvedValueOnce({ items });
      const result = await cobrancaPlataformaService.listEmpresas();
      expect(result).toEqual(items);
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
    it("chama PUT com trialFim", async () => {
      const empresa = { id: 1, nome: "Alfa", estado: "TRIAL", isenta: false, trialFim: "2026-12-31" };
      mockApi.mockResolvedValueOnce(empresa);
      const result = await cobrancaPlataformaService.estenderTrial(1, "2026-12-31");
      expect(result).toEqual(empresa);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/1/trial",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("setIsencao", () => {
    it("chama PUT com isenta=true e motivo", async () => {
      const empresa = { id: 1, nome: "Alfa", estado: "ISENTA", isenta: true, motivoIsencao: "Parceiro" };
      mockApi.mockResolvedValueOnce(empresa);
      const result = await cobrancaPlataformaService.setIsencao(1, true, "Parceiro");
      expect(result.isenta).toBe(true);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/empresas/1/isencao",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("listModulos", () => {
    it("retorna lista de módulos", async () => {
      const items = [{ id: 1, nome: "Base", code: "base", is_active: true, precoVigenteCentavos: 9900 }];
      mockApi.mockResolvedValueOnce({ items });
      const result = await cobrancaPlataformaService.listModulos();
      expect(result).toEqual(items);
    });
  });

  describe("createModulo", () => {
    it("chama POST com payload correto", async () => {
      const modulo = { id: 2, nome: "Pro", code: "pro", is_active: true };
      mockApi.mockResolvedValueOnce(modulo);
      const result = await cobrancaPlataformaService.createModulo({ nome: "Pro", code: "pro" });
      expect(result).toEqual(modulo);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/modulos", expect.objectContaining({ method: "POST" }));
    });
  });

  describe("toggleModulo", () => {
    it("chama PUT com is_active=false para desativar", async () => {
      const modulo = { id: 1, nome: "Base", code: "base", is_active: false };
      mockApi.mockResolvedValueOnce(modulo);
      const result = await cobrancaPlataformaService.toggleModulo(1, false);
      expect(result.is_active).toBe(false);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/modulos/1", expect.objectContaining({ method: "PUT" }));
    });
  });

  describe("addPreco", () => {
    it("chama POST com valorCentavos e motivo", async () => {
      const modulo = { id: 1, nome: "Base", code: "base", is_active: true, precoVigenteCentavos: 14900 };
      mockApi.mockResolvedValueOnce(modulo);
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
      const modulo = { id: 1, nome: "Base", code: "base", is_active: true };
      mockApi.mockResolvedValueOnce(modulo);
      await cobrancaPlataformaService.sincronizarModulo(1);
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/modulos/1/sincronizar",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  describe("getRegua", () => {
    it("retorna configuração da régua global", async () => {
      const regua = { trial_days: 14, dias_aviso: 5, dias_restrita: 10, dias_suspensa: 15, dias_cortada: 30, stale_hours: 48 };
      mockApi.mockResolvedValueOnce(regua);
      const result = await cobrancaPlataformaService.getRegua();
      expect(result).toEqual(regua);
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/regua");
    });
  });

  describe("updateRegua", () => {
    it("chama PUT com motivo obrigatório", async () => {
      const regua = { trial_days: 14, dias_aviso: 5, dias_restrita: 10, dias_suspensa: 15, dias_cortada: 30, stale_hours: 48 };
      mockApi.mockResolvedValueOnce(regua);
      await cobrancaPlataformaService.updateRegua({ ...regua, motivo: "Ajuste anual" });
      expect(mockApi).toHaveBeenCalledWith(
        "/api/platform/billing/regua",
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  describe("getReguaEmpresa", () => {
    it("retorna override da régua da empresa", async () => {
      mockApi.mockResolvedValueOnce({ dias_aviso: 3 });
      const result = await cobrancaPlataformaService.getReguaEmpresa(5);
      expect(result).toEqual({ dias_aviso: 3 });
      expect(mockApi).toHaveBeenCalledWith("/api/platform/billing/empresas/5/regua");
    });
  });

  describe("setReguaEmpresa", () => {
    it("chama PUT para override de empresa", async () => {
      mockApi.mockResolvedValueOnce({ dias_aviso: 3 });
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
