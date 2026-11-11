import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  GEOCODE_TIMEOUT_MS, addressKey, buildEmbedUrl, buildGeocodeQueries, buildOsmLink, geocodeAddress, isAddressSufficient, resetGeocodeState,
  type AddressParts,
} from "./geocodeService";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const addr = (p: Partial<AddressParts> = {}): AddressParts => ({
  street: "Avenida Paulista", number: "1000", district: "Bela Vista", city: "São Paulo", state: "SP", zip: "01310-100", ...p,
});
const HOUSE = [{ lat: "-23.5614", lon: "-46.6559", place_rank: 30 }];
const CITY = [{ lat: "-23.55", lon: "-46.63", place_rank: 16 }];
const opts = { minIntervalMs: 0 };

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetGeocodeState();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("montagem das consultas", () => {
  it("endereço completo primeiro; depois CEP; depois cidade/UF (sem duplicadas)", () => {
    expect(buildGeocodeQueries(addr())).toEqual([
      "Avenida Paulista, 1000, Bela Vista, São Paulo, SP, 01310-100, Brasil",
      "01310-100, São Paulo, SP, Brasil",
      "São Paulo, SP, Brasil",
    ]);
  });
  it("sem logradouro começa pelo CEP; sem CEP nem logradouro só cidade/UF", () => {
    expect(buildGeocodeQueries(addr({ street: "", number: "" }))[0]).toBe("01310-100, São Paulo, SP, Brasil");
    expect(buildGeocodeQueries(addr({ street: "", zip: "" }))).toEqual(["São Paulo, SP, Brasil"]);
  });
  it("logradouro sem número e espaços extras", () => {
    expect(buildGeocodeQueries(addr({ number: "", street: "  Rua   A ", zip: "", district: "" }))[0]).toBe("Rua A, São Paulo, SP, Brasil");
  });
  it("insuficiente: sem CEP, sem cidade+UF e sem logradouro+cidade", () => {
    expect(isAddressSufficient(addr({ street: "", city: "", state: "", zip: "" }))).toBe(false);
    expect(isAddressSufficient(addr({ street: "Rua A", city: "", state: "SP", zip: "123" }))).toBe(false);
    expect(isAddressSufficient(addr({ street: "Rua A", state: "", zip: "" }))).toBe(true);
    expect(isAddressSufficient(addr({ street: "", city: "", state: "", zip: "01310100" }))).toBe(true);
    expect(buildGeocodeQueries(addr({ street: "", city: "", state: "", zip: "" }))).toEqual([]);
  });
  it("addressKey ignora caixa, espaços e máscara do CEP", () => {
    expect(addressKey(addr())).toBe(addressKey(addr({ street: " avenida  paulista", zip: "01310100" })));
    expect(addressKey(addr())).not.toBe(addressKey(addr({ number: "1001" })));
  });
});

describe("URLs do mapa", () => {
  it("embed: bbox/marker numéricos, layer mapnik, host do OpenStreetMap", () => {
    const url = new URL(buildEmbedUrl({ lat: -23.5614, lon: -46.6559, span: 0.004 })!);
    expect(url.origin + url.pathname).toBe("https://www.openstreetmap.org/export/embed.html");
    expect(url.searchParams.get("layer")).toBe("mapnik");
    expect(url.searchParams.get("marker")).toBe("-23.561400,-46.655900");
    expect(url.searchParams.get("bbox")).toBe("-46.659900,-23.563400,-46.651900,-23.559400");
  });
  it("coordenadas ou recorte inválidos => null (nada de URL montada com lixo)", () => {
    expect(buildEmbedUrl({ lat: 91, lon: 0, span: 0.01 })).toBeNull();
    expect(buildEmbedUrl({ lat: 0, lon: -181, span: 0.01 })).toBeNull();
    expect(buildEmbedUrl({ lat: Number.NaN, lon: 0, span: 0.01 })).toBeNull();
    expect(buildEmbedUrl({ lat: 0, lon: 0, span: 0 })).toBeNull();
    expect(buildEmbedUrl({ lat: 0, lon: 0, span: 99 })).toBeNull();
    expect(buildOsmLink({ lat: 0, lon: Number.POSITIVE_INFINITY })).toBeNull();
  });
  it("link para abrir no OpenStreetMap", () => {
    expect(buildOsmLink({ lat: -23.5614, lon: -46.6559 })).toBe("https://www.openstreetmap.org/?mlat=-23.561400&mlon=-46.655900#map=17/-23.561400/-46.655900");
  });
});

describe("geocodeAddress (Nominatim)", () => {
  it("sucesso de nível de endereço: 1 requisição, parâmetros da política e sem 'aproximado'", async () => {
    fetchMock.mockImplementation(async () => json(HOUSE));
    const r = await geocodeAddress(addr(), opts);
    expect(r).toEqual({ status: "ok", point: { lat: -23.5614, lon: -46.6559, span: 0.004, approximate: false } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe("https://nominatim.openstreetmap.org/search");
    expect(u.searchParams.get("format")).toBe("jsonv2");
    expect(u.searchParams.get("limit")).toBe("1");
    expect(u.searchParams.get("countrycodes")).toBe("br");
    expect(u.searchParams.get("q")).toBe("Avenida Paulista, 1000, Bela Vista, São Paulo, SP, 01310-100, Brasil");
    expect(init.credentials).toBe("omit");
  });

  it("resultado de baixa precisão (cidade) vem como aproximado, com recorte maior", async () => {
    fetchMock.mockImplementation(async () => json(CITY));
    const r = await geocodeAddress(addr(), opts);
    expect(r).toMatchObject({ status: "ok", point: { approximate: true, span: 0.04 } });
  });

  it("rua (place_rank 26) tem recorte médio e é aproximado; sem place_rank também", async () => {
    fetchMock.mockResolvedValueOnce(json([{ lat: "-23.5", lon: "-46.6", place_rank: 26 }]));
    expect(await geocodeAddress(addr({ number: "1" }), opts)).toMatchObject({ point: { span: 0.008, approximate: true } });
    resetGeocodeState();
    fetchMock.mockResolvedValueOnce(json([{ lat: "-23.5", lon: "-46.6" }]));
    expect(await geocodeAddress(addr({ number: "2" }), opts)).toMatchObject({ point: { approximate: true } });
  });

  it("sem resultado no endereço completo: tenta CEP e depois cidade; resultado de fallback é aproximado", async () => {
    fetchMock.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json(HOUSE));
    const r = await geocodeAddress(addr(), opts);
    expect(r).toMatchObject({ status: "ok", point: { approximate: true } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[1][0] as string).searchParams.get("q")).toBe("01310-100, São Paulo, SP, Brasil");
  });

  it("nenhuma consulta acha: empty (3 requisições no máximo); empty vai para o cache", async () => {
    fetchMock.mockImplementation(async () => json([]));
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "empty" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "empty" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("endereço insuficiente: sem rede", async () => {
    expect(await geocodeAddress(addr({ street: "", city: "", state: "", zip: "" }), opts)).toEqual({ status: "insufficient" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cache por consulta: a mesma busca não repete a requisição (e o cache de fallback marca aproximado)", async () => {
    fetchMock.mockImplementation(async () => json(HOUSE));
    await geocodeAddress(addr(), opts);
    const again = await geocodeAddress(addr(), opts);
    expect(again.status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockClear();
    // a consulta "CEP, cidade" já está em cache (como hit de nível de endereço); usada como fallback vira aproximada
    resetGeocodeState();
    fetchMock.mockResolvedValueOnce(json(HOUSE));
    await geocodeAddress(addr({ street: "" }), opts);
    fetchMock.mockResolvedValueOnce(json([]));
    const viaFallback = await geocodeAddress(addr({ number: "9" }), opts);
    expect(viaFallback).toMatchObject({ status: "ok", point: { approximate: true } });
  });

  it("erro de rede, HTTP != 2xx, JSON fora do formato e coordenadas inválidas; erro não vai para o cache", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("x"));
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 429 }));
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "error" });
    fetchMock.mockResolvedValueOnce(json({ not: "array" }));
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "error" });
    fetchMock.mockImplementation(async () => json([{ lat: "999", lon: "0", place_rank: 30 }]));
    expect(await geocodeAddress(addr(), opts)).toEqual({ status: "empty" });
    resetGeocodeState();
    fetchMock.mockImplementation(async () => json(HOUSE));
    expect((await geocodeAddress(addr(), opts)).status).toBe("ok");
  });

  it("timeout aborta e vira erro", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_res, rej) => {
      init.signal!.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
    }));
    const p = geocodeAddress(addr(), opts);
    await vi.advanceTimersByTimeAsync(GEOCODE_TIMEOUT_MS + 1);
    expect(await p).toEqual({ status: "error" });
  });

  it("trava de reentrada: só 1 por vez; a segunda chamada devolve busy sem rede", async () => {
    let release!: (r: Response) => void;
    fetchMock.mockImplementation(() => new Promise<Response>((r) => { release = r; }));
    const first = geocodeAddress(addr(), opts);
    expect(await geocodeAddress(addr({ number: "5" }), opts)).toEqual({ status: "busy" });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    release(json(HOUSE));
    expect((await first).status).toBe("ok");
    fetchMock.mockImplementation(async () => json(HOUSE));
    expect((await geocodeAddress(addr({ number: "6" }), opts)).status).toBe("ok");
  });

  it("respeita o intervalo mínimo entre requisições (política de 1 req/s)", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => json([]));
    const p = geocodeAddress(addr(), { minIntervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toEqual({ status: "empty" });
  });

  it("sinal abortado cancela sem rede", async () => {
    const c = new AbortController();
    c.abort();
    expect(await geocodeAddress(addr(), { ...opts, signal: c.signal })).toEqual({ status: "error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
