import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { hemovidaService } from "./hemovidaService";

/**
 * getDonors com o apiClient REAL e só o `fetch` simulado: confere a querystring que realmente vai
 * à rede, em especial `tipo` como array (novo) virando CSV e `tipo` como string única (compatibilidade).
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const emptyPage = {
  data: [], total: 0, page: 0, pageSize: 50, totalPages: 1,
  counts: {
    CUMPRIDO: 0, PROXIMO: 0, AGUARDANDO: 0, total: 0, prontos: 0,
    ajuste: 0, invalidos: 0, contatados: 0, prontosNoCumprido: 0, mediaDiasAguardando: 0,
  },
};

let fetchMock: ReturnType<typeof vi.fn>;
const sentUrl = () => (fetchMock.mock.calls.at(-1) as [string, RequestInit])[0];

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(json(emptyPage));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("hemovidaService.getDonors: querystring real enviada ao fetch", () => {
  it("tipo como array vira CSV único no parâmetro tipo", async () => {
    await hemovidaService.getDonors({ tipo: ["A+", "A-", "O+", "O-"] });
    const url = sentUrl();
    expect(url).toContain("tipo=A%2B%2CA-%2CO%2B%2CO-");
  });

  it("tipo como string única mantém o comportamento anterior", async () => {
    await hemovidaService.getDonors({ tipo: "O-" });
    expect(sentUrl()).toContain("tipo=O-");
  });

  it("array com 1 único tipo também vira CSV (sem vírgula, idêntico à string)", async () => {
    await hemovidaService.getDonors({ tipo: ["AB+"] });
    expect(sentUrl()).toContain("tipo=AB%2B");
  });

  it("sem tipo: parâmetro tipo não aparece na URL", async () => {
    await hemovidaService.getDonors({ situacao: "INTERVALO CUMPRIDO" });
    expect(sentUrl()).not.toContain("tipo=");
  });

  it("array vazio: não manda tipo= (arrays são truthy em JS, mas o length é checado)", async () => {
    await hemovidaService.getDonors({ tipo: [] });
    expect(sentUrl()).not.toContain("tipo=");
  });

  it("outros params continuam na URL junto do tipo em CSV", async () => {
    await hemovidaService.getDonors({ tipo: ["A+", "O-"], search: "ana", page: 1, pageSize: 50 });
    const url = sentUrl();
    expect(url).toContain("page=1");
    expect(url).toContain("pageSize=50");
    expect(url).toContain("search=ana");
    expect(url).toContain("tipo=A%2B%2CO-");
  });
});
