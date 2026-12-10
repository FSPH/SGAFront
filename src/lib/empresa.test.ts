import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { empresaFromLocation, empresaPadrao, normalizeEmpresaSlug, rememberEmpresa, resolveEmpresaSlug, withEmpresa } from "./empresa";

beforeEach(() => { sessionStorage.clear(); window.location.hash = ""; });
afterEach(() => { vi.unstubAllEnvs(); window.location.hash = ""; sessionStorage.clear(); });

describe("normalizeEmpresaSlug", () => {
  it("aceita slug válido (normaliza caixa e espaços) e recusa o resto", () => {
    expect(normalizeEmpresaSlug(" Padrao ")).toBe("padrao");
    expect(normalizeEmpresaSlug("hospital-2")).toBe("hospital-2");
    for (const bad of ["", "-a", "a-", "a/b", "a b", "..", "x?y=1", 5, null, undefined]) expect(normalizeEmpresaSlug(bad)).toBeNull();
  });
});

describe("empresaPadrao", () => {
  it("usa VITE_EMPRESA_PADRAO e cai em 'padrao' se ausente ou inválida", () => {
    expect(empresaPadrao()).toBe("padrao");
    vi.stubEnv("VITE_EMPRESA_PADRAO", "Acme");
    expect(empresaPadrao()).toBe("acme");
    vi.stubEnv("VITE_EMPRESA_PADRAO", "a/b");
    expect(empresaPadrao()).toBe("padrao");
  });
});

describe("empresaFromLocation", () => {
  it("lê ?empresa= do hash (HashRouter) e da URL crua; o hash vence", () => {
    expect(empresaFromLocation({ hash: "#/agendar?empresa=acme", search: "" })).toBe("acme");
    expect(empresaFromLocation({ hash: "#/agendar", search: "?empresa=beta" })).toBe("beta");
    expect(empresaFromLocation({ hash: "#/agendar?empresa=acme", search: "?empresa=beta" })).toBe("acme");
    expect(empresaFromLocation({ hash: "#/agendar", search: "" })).toBeNull();
    expect(empresaFromLocation({ hash: "#/agendar?empresa=../x", search: "" })).toBeNull();
  });
});

describe("resolveEmpresaSlug", () => {
  it("ordem: argumento > query > aba (sessionStorage) > padrão", () => {
    expect(resolveEmpresaSlug()).toBe("padrao");

    vi.stubEnv("VITE_EMPRESA_PADRAO", "acme");
    expect(resolveEmpresaSlug()).toBe("acme");

    rememberEmpresa("guardada");
    expect(resolveEmpresaSlug()).toBe("guardada");

    window.location.hash = "#/agendar?empresa=da-url";
    expect(resolveEmpresaSlug()).toBe("da-url");
    // a escolha da URL fica para a navegação interna que perde a query
    window.location.hash = "#/agendar/outra-agenda";
    expect(resolveEmpresaSlug()).toBe("da-url");

    expect(resolveEmpresaSlug("explicita")).toBe("explicita");
    expect(resolveEmpresaSlug("inválida!")).toBe("explicita"); // inválido cai no que a aba já guardava
  });

  it("slug inválido na aba é ignorado", () => {
    sessionStorage.setItem("sga_empresa", "a/b");
    expect(resolveEmpresaSlug()).toBe("padrao");
  });
});

describe("withEmpresa", () => {
  it("só acrescenta a empresa quando difere do padrão", () => {
    expect(withEmpresa(new URLSearchParams({ c: "t" }), "padrao").toString()).toBe("c=t");
    expect(withEmpresa(new URLSearchParams({ c: "t" }), "acme").toString()).toBe("c=t&empresa=acme");
  });
});
