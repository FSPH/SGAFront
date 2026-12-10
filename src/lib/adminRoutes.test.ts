import { describe, it, expect } from "vitest";
import { ADMIN_ROUTES, adminPathForTab } from "./adminRoutes";

describe("adminPathForTab", () => {
  it.each([
    ["settings", ADMIN_ROUTES.configuracoes], ["ticket-flow", ADMIN_ROUTES.fluxo], ["history", ADMIN_ROUTES.historico],
    ["units", ADMIN_ROUTES.unidades], ["services", ADMIN_ROUTES.servicos], ["workflows", ADMIN_ROUTES.fluxos],
    ["rooms", ADMIN_ROUTES.salas], ["priorities", ADMIN_ROUTES.prioridades], ["display", ADMIN_ROUTES.paineis],
    ["totem", ADMIN_ROUTES.totens], ["analytics", ADMIN_ROUTES.analytics], ["stats", ADMIN_ROUTES.analytics],
  ])("aba antiga %s abre %s", (tab, path) => {
    expect(adminPathForTab(tab)).toBe(path);
  });

  it.each([null, undefined, "", "inexistente", "toString", "__proto__"])("aba ausente ou desconhecida (%s) cai no Analytics", (tab) => {
    expect(adminPathForTab(tab)).toBe(ADMIN_ROUTES.analytics);
  });

  it("todas as rotas ficam sob /admin (a permissão '/admin' libera todas)", () => {
    Object.values(ADMIN_ROUTES).forEach((p) => expect(p.startsWith("/admin/")).toBe(true));
  });
});
