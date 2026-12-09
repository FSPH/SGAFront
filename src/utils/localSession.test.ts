import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { applyMe, homePathForMe, loginLocal, readLocalSession } from "./localSession";
import { getEmpresaName, getLocalRoleLabel, getUserFullName, getUserId } from "./authHelpers";
import { readPermissions } from "./routePermissions";
import type { Me } from "@/shared/auth";

const me = (over: Partial<Me["usuario"]> = {}, permissoes = ["app.acessar", "chamada.operar"]): Me => ({
  usuario: { id: 7, nome: "Ana Souza", email: "ana@x.co", isEmpresaAdmin: false, isSuperAdmin: false, mustChangePassword: false, ...over },
  empresa: { id: 2, nome: "Hemocentro", slug: "hemo" },
  permissoes,
});

beforeEach(() => { sessionStorage.clear(); vi.stubEnv("VITE_AUTH_MODE", "local"); vi.stubEnv("VITE_API_BASE", ""); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("localSession", () => {
  it("guarda o perfil nas chaves que o app já lê", () => {
    applyMe(me());
    expect(readLocalSession()?.user.id).toBe(7);
    expect(getUserId()).toBe(7);
    expect(getUserFullName()).toBe("Ana Souza");
    expect(getEmpresaName()).toBe("Hemocentro");
    expect(getLocalRoleLabel()).toBe("Operador");
    expect(readPermissions()).toEqual(["app.acessar", "chamada.operar"]);
  });

  it("destino pós-login: troca obrigatória, plataforma ou primeira tela", () => {
    expect(homePathForMe(me({ mustChangePassword: true }))).toBe("/trocar-senha");
    expect(homePathForMe(me({ isSuperAdmin: true }, ["plataforma.empresas.gerir"]))).toBe("/plataforma");
    expect(homePathForMe(me())).toBe("/quick-access");
    expect(homePathForMe(me({}, []))).toBe("/403");
  });

  it("login da empresa omite slug vazio; super-admin usa a rota de plataforma", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(me()), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await loginLocal({ slug: "", email: "a@b.co", senha: "x" });
    await loginLocal({ slug: "ignorado", email: "a@b.co", senha: "x" }, true);
    const [[u1, c1], [u2, c2]] = fetchMock.mock.calls as unknown as [[string, RequestInit], [string, RequestInit]];
    expect(u1).toBe("/api/auth/login");
    expect(JSON.parse(c1.body as string)).toEqual({ email: "a@b.co", senha: "x" });
    expect(c1.credentials).toBe("include");
    expect(u2).toBe("/api/platform/auth/login");
    expect(JSON.parse(c2.body as string)).toEqual({ email: "a@b.co", senha: "x" });
  });
});
