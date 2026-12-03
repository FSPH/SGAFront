import { describe, it, expect } from "vitest";
import { hashRedirectTarget, isPublicPath } from "./publicRoutes";

const loc = (pathname: string, search = "", hash = "") => ({ pathname, search, hash, origin: "https://agenda.example.org" });

describe("hashRedirectTarget (link do back sem '#', app em HashRouter)", () => {
  it("/convite/<slug>?c=<token> vira /#/convite/<slug>?c=<token>, preservando a query", () => {
    expect(hashRedirectTarget(loc("/convite/igreja-central", "?c=abc_DEF-123"))).toBe("https://agenda.example.org/#/convite/igreja-central?c=abc_DEF-123");
  });
  it("/c/<código> vira /#/c/<código>", () => {
    expect(hashRedirectTarget(loc("/c/ABCD2345"))).toBe("https://agenda.example.org/#/c/ABCD2345");
  });
  it("não mexe quando já há hash, na raiz ou em caminho privado", () => {
    expect(hashRedirectTarget(loc("/", "", "#/convite/x?c=1"))).toBeNull();
    expect(hashRedirectTarget(loc("/convite/x", "?c=1", "#/convite/x"))).toBeNull();
    expect(hashRedirectTarget(loc("/"))).toBeNull();
    expect(hashRedirectTarget(loc("/admin"))).toBeNull();
    expect(hashRedirectTarget(loc("/captacao/agendas"))).toBeNull();
  });
  it("convite e link curto são rotas públicas (sem sessão); prefixos parecidos não", () => {
    for (const p of ["/convite/x", "/c/ABCD2345"]) expect(isPublicPath(p)).toBe(true);
    for (const p of ["/captacao", "/convitex", "/cx/1"]) expect(isPublicPath(p)).toBe(false);
  });
});
