import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { apiClient, resetRefreshStateForTests } from "./apiClient";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let calls: string[];
beforeEach(() => {
  vi.stubEnv("VITE_AUTH_MODE", "local"); vi.stubEnv("VITE_API_BASE", "");
  resetRefreshStateForTests();
  calls = [];
  window.location.hash = "#/";
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

/** Back falso: dados exigem o cookie "novo" (só existe depois do refresh). */
function fakeBackend(refreshStatus = 200) {
  let renewed = false;
  const fetchMock = vi.fn(async (url: string) => {
    calls.push(url);
    if (url.endsWith("/api/auth/refresh")) {
      await new Promise((r) => setTimeout(r, 10));
      if (refreshStatus === 200) renewed = true;
      return refreshStatus === 200 ? json(200, { ok: true }) : json(refreshStatus, { error: "x" });
    }
    return renewed ? json(200, { ok: url }) : json(401, { error: "expirada" });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("apiClient: refresh single-flight (modo local)", () => {
  it("várias 401 simultâneas disparam UM refresh e todas as chamadas são refeitas", async () => {
    fakeBackend();
    const res = await Promise.all([apiClient<{ ok: string }>("/api/a"), apiClient<{ ok: string }>("/api/b"), apiClient<{ ok: string }>("/api/c")]);
    expect(res.map((r) => r.ok)).toEqual(["/api/a", "/api/b", "/api/c"]);
    expect(calls.filter((u) => u.endsWith("/api/auth/refresh"))).toHaveLength(1);
  });

  it("refresh recusado (401): limpa a sessão e vai ao /login", async () => {
    fakeBackend(401);
    sessionStorage.setItem("_upf", "x");
    await expect(apiClient("/api/a")).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem("_upf")).toBeNull();
    expect(window.location.hash).toMatch(/^#\/login/);
  });

  it("erro transitório no refresh (503) mantém a sessão e não redireciona", async () => {
    fakeBackend(503);
    sessionStorage.setItem("_upf", "x");
    await expect(apiClient("/api/a")).rejects.toMatchObject({ status: 401 });
    expect(sessionStorage.getItem("_upf")).toBe("x");
    expect(window.location.hash).not.toMatch(/login/);
  });

  it("o login não dispara refresh (401 = credenciais inválidas)", async () => {
    fakeBackend();
    await expect(apiClient("/api/auth/login", { method: "POST", body: "{}", skipAuthRedirect: true })).rejects.toMatchObject({ status: 401 });
    expect(calls.some((u) => u.endsWith("/api/auth/refresh"))).toBe(false);
  });
});
