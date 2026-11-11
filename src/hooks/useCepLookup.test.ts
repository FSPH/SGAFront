import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearCepCache } from "@/services/cepService";
import { useCepLookup } from "./useCepLookup";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clearCepCache();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("useCepLookup", () => {
  it("idle -> loading -> ok, devolvendo o resultado; reset volta ao idle", async () => {
    fetchMock.mockImplementation(async () => json({ localidade: "Itu", uf: "SP" }));
    const { result } = renderHook(() => useCepLookup());
    expect(result.current.status).toBe("idle");
    let r: Awaited<ReturnType<typeof result.current.search>> = null;
    await act(async () => { r = await result.current.search("13300000"); });
    expect(r).toMatchObject({ status: "ok" });
    expect(result.current.status).toBe("ok");
    act(() => result.current.reset());
    expect(result.current.status).toBe("idle");
  });

  it("CEP inválido => invalid sem rede", async () => {
    const { result } = renderHook(() => useCepLookup());
    await act(async () => { await result.current.search("12"); });
    expect(result.current.status).toBe("invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uma consulta por vez: a nova cancela a anterior (a antiga devolve null e não altera o estado)", async () => {
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      if (_url.includes("11111111")) return;
      resolve(json({ localidade: "Itu", uf: "SP" }));
    }));
    const { result } = renderHook(() => useCepLookup());
    let first: unknown = "pending";
    let second: unknown = "pending";
    await act(async () => {
      const p1 = result.current.search("11111111").then((v) => { first = v; });
      const p2 = result.current.search("13300000").then((v) => { second = v; });
      await Promise.all([p1, p2]);
    });
    expect(first).toBeNull();
    expect(second).toMatchObject({ status: "ok" });
    expect(result.current.status).toBe("ok");
  });

  it("desmontar cancela a consulta pendente", async () => {
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementation((_url: string, init: RequestInit) => new Promise((_res, rej) => {
      signal = init.signal as AbortSignal;
      signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
    }));
    const { result, unmount } = renderHook(() => useCepLookup());
    let pending!: Promise<unknown>;
    act(() => { pending = result.current.search("11111111"); });
    unmount();
    expect(signal?.aborted).toBe(true);
    expect(await pending).toBeNull();
  });
});
