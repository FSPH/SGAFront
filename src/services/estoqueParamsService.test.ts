import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { estoqueParamsService, ESTOQUE_PARAM_FIELDS } from "./estoqueParamsService";

const api = vi.mocked(apiClient);
// `mockReset()` devolve o próprio mock (encadeável); se o hook retornar isso, o Vitest o trata como
// teardown implícito e chama `api()` de novo sozinho depois do teste — daí as chaves, para não retornar nada.
beforeEach(() => { api.mockReset(); });

describe("estoqueParamsService", () => {
  it("getParams faz GET na rota admin montada no backend (/api/admin/captacao + /hemovida/params)", async () => {
    api.mockResolvedValue([]);
    expect(await estoqueParamsService.getParams()).toEqual([]);
    expect(api).toHaveBeenCalledWith("/api/admin/captacao/hemovida/params");
  });

  it("patchParam faz PATCH com id no path e body JSON parcial", async () => {
    const dto = { id_param: 3, grupoabo: "AB", fatorrh: "P" };
    api.mockResolvedValue(dto);
    expect(await estoqueParamsService.patchParam(3, { estoque_ideal: 7.5 })).toBe(dto);
    expect(api).toHaveBeenCalledWith("/api/admin/captacao/hemovida/params/3", { method: "PATCH", body: '{"estoque_ideal":7.5}' });
  });

  it("propaga o erro do apiClient (o modal exibe a mensagem)", async () => {
    const err = Object.assign(new Error("ordem inválida"), { status: 400, code: "INVALID_ORDER" });
    api.mockRejectedValue(err);
    await expect(estoqueParamsService.patchParam(1, { estoque_min: 1 })).rejects.toMatchObject({ status: 400, code: "INVALID_ORDER" });
  });

  it("campos editáveis espelham PARAM_FIELDS do backend", () => {
    expect(ESTOQUE_PARAM_FIELDS).toEqual([
      "estoque_min", "estoque_emergencia", "estoque_critico_min", "estoque_critico_max",
      "estoque_alerta_min", "estoque_alerta_max", "estoque_ideal",
    ]);
  });
});
