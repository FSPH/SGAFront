import { describe, it, expect, vi, afterEach } from "vitest";

const local = vi.hoisted(() => ({ value: true }));
vi.mock("@/lib/authMode", () => ({ isLocalAuth: () => local.value }));

import { canManageInternalNotifications } from "./routePermissions";
import { hasLocalRoutePermission } from "./localPermissions";

afterEach(() => { local.value = true; });

describe("permissão de notificações do sistema", () => {
  it("modo local exige sistema.notificacoes.gerir (rota e helper)", () => {
    expect(canManageInternalNotifications(["sistema.notificacoes.gerir"])).toBe(true);
    expect(canManageInternalNotifications(["sistema.consentimento.gerir"])).toBe(false);
    expect(hasLocalRoutePermission("/admin/notificacoes", ["sistema.notificacoes.gerir"])).toBe(true);
    expect(hasLocalRoutePermission("/admin/notificacoes", ["sistema.configuracoes.ler"])).toBe(false);
  });

  it("modo barramento exige administrador exato", () => {
    local.value = false;
    expect(canManageInternalNotifications(["/admin"])).toBe(true);
    expect(canManageInternalNotifications(["/admin/totems"])).toBe(false);
  });
});
