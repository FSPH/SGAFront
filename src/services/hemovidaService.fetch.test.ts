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

describe("hemovidaService: espelho de doadores (contagem e sync)", () => {
  it("contagens: false manda contagens=0; padrão não manda; atualizar não existe mais", async () => {
    fetchMock.mockImplementation(async () => json(emptyPage));
    await hemovidaService.getDonors({ tipo: ["O-"], contagens: false });
    expect(sentUrl()).toContain("contagens=0");
    await hemovidaService.getDonors({ tipo: ["O-"] });
    expect(sentUrl()).not.toContain("contagens");
    expect(sentUrl()).not.toContain("atualizar");
  });

  it("getContagem: uma chamada GET com o tipo em falta codificado", async () => {
    fetchMock.mockResolvedValue(json({ total: { elegiveis: 3 } }));
    await hemovidaService.getContagem("A+");
    expect(sentUrl()).toMatch(/\/api\/admin\/captacao\/hemovida\/doadores\/contagem\?tipoSanguineo=A%2B$/);
  });

  it("getSyncStatus: GET /doadores/sync; syncNow: POST /doadores/sync", async () => {
    fetchMock.mockResolvedValue(json({ emAndamento: false }));
    await hemovidaService.getSyncStatus();
    expect(sentUrl()).toMatch(/\/hemovida\/doadores\/sync$/);
    fetchMock.mockResolvedValue(json({ execucaoId: "1", emAndamento: true }, 202));
    expect(await hemovidaService.syncNow()).toEqual({ execucaoId: "1", emAndamento: true });
    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    expect(url).toMatch(/\/hemovida\/doadores\/sync$/);
    expect(init.method).toBe("POST");
  });

  it("syncNow 429: ApiError com o Retry-After", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "Aguarde", code: "SYNC_COOLDOWN" }), {
      status: 429, headers: { "content-type": "application/json", "Retry-After": "120" },
    }));
    await expect(hemovidaService.syncNow()).rejects.toMatchObject({ status: 429, code: "SYNC_COOLDOWN", retryAfterSeconds: 120 });
  });
});

describe("hemovidaService.enviarConvite", () => {
  it("POST com a mensagem no corpo, na URL do registro", async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    await hemovidaService.enviarConvite("123", "Olá, Ana!");
    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    expect(url).toMatch(/\/hemovida\/doadores\/123\/convite$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ mensagem: "Olá, Ana!" });
  });

  it("409 CONTATO_BLOQUEADO: ApiError com o código", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: "parou", code: "CONTATO_BLOQUEADO" }), {
      status: 409, headers: { "content-type": "application/json" },
    }));
    await expect(hemovidaService.enviarConvite("123", "oi")).rejects.toMatchObject({ status: 409, code: "CONTATO_BLOQUEADO" });
  });
});
