import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CEP_TIMEOUT_MS, cepDigits, clearCepCache, formatCep, isValidCep, lookupCep } from "./cepService";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const VIACEP_OK = { cep: "01310-100", logradouro: "Avenida Paulista", bairro: "Bela Vista", localidade: "São Paulo", uf: "sp" };

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  clearCepCache();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("máscara e validação do CEP", () => {
  it("cepDigits/formatCep: só dígitos, até 8, máscara 00000-000", () => {
    expect(cepDigits("01.310-100x9")).toBe("01310100");
    expect(formatCep("01310100")).toBe("01310-100");
    expect(formatCep("0131")).toBe("0131");
    expect(formatCep("013101009")).toBe("01310-100");
    expect(formatCep("")).toBe("");
  });
  it("isValidCep exige exatamente 8 dígitos", () => {
    expect(isValidCep("01310-100")).toBe(true);
    expect(isValidCep("0131010")).toBe(false);
    expect(isValidCep("013101000")).toBe(false);
    expect(isValidCep("")).toBe(false);
  });
});

describe("lookupCep (ViaCEP)", () => {
  it("sucesso: chama só o ViaCEP com o CEP, valida e normaliza a resposta", async () => {
    fetchMock.mockImplementation(async () => json(VIACEP_OK));
    const r = await lookupCep("01310-100");
    expect(r).toEqual({ status: "ok", address: { zip: "01310100", street: "Avenida Paulista", district: "Bela Vista", city: "São Paulo", state: "SP" } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://viacep.com.br/ws/01310100/json/");
    expect(init.credentials).toBe("omit");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("CEP genérico de cidade vem sem logradouro e bairro (strings vazias)", async () => {
    fetchMock.mockImplementation(async () => json({ localidade: "Itu", uf: "SP", logradouro: "", bairro: "" }));
    expect(await lookupCep("13300000")).toEqual({ status: "ok", address: { zip: "13300000", street: "", district: "", city: "Itu", state: "SP" } });
  });

  it("CEP inválido não chama a rede", async () => {
    expect(await lookupCep("123")).toEqual({ status: "invalid" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("{erro:true} (e a forma antiga \"true\") e HTTP 400 = não encontrado", async () => {
    fetchMock.mockResolvedValueOnce(json({ erro: true }));
    expect(await lookupCep("99999999")).toEqual({ status: "not_found" });
    fetchMock.mockResolvedValueOnce(json({ erro: "true" }));
    expect(await lookupCep("88888888")).toEqual({ status: "not_found" });
    fetchMock.mockResolvedValueOnce(new Response("Bad Request", { status: 400 }));
    expect(await lookupCep("77777777")).toEqual({ status: "not_found" });
  });

  it("falha de rede, HTTP 5xx e JSON fora do formato = erro (e erro não vai para o cache)", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await lookupCep("01310100")).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(new Response("oops", { status: 503 }));
    expect(await lookupCep("01310100")).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(json("não é objeto"));
    expect(await lookupCep("01310100")).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(json({ localidade: 123 }));
    expect(await lookupCep("01310100")).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(json(VIACEP_OK));
    expect((await lookupCep("01310100")).status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("cache em memória por CEP (sucesso e não encontrado)", async () => {
    fetchMock.mockImplementation(async () => json(VIACEP_OK));
    await lookupCep("01310100");
    await lookupCep("01310-100");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementation(async () => json({ erro: true }));
    await lookupCep("99999999");
    await lookupCep("99999999");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("timeout (~5 s) aborta a requisição e vira erro", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    const p = lookupCep("01310100");
    await vi.advanceTimersByTimeAsync(CEP_TIMEOUT_MS + 1);
    expect(await p).toEqual({ status: "error" });
  });

  it("sinal externo já abortado ou abortado no meio cancela", async () => {
    const pre = new AbortController();
    pre.abort();
    expect(await lookupCep("01310100", { signal: pre.signal })).toEqual({ status: "error" });
    expect(fetchMock).not.toHaveBeenCalled();
    const mid = new AbortController();
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    const p = lookupCep("01310100", { signal: mid.signal });
    mid.abort();
    expect(await p).toEqual({ status: "error" });
  });
});
