import { describe, it, expect, vi } from "vitest";

const store = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock("./storage", () => ({ readKey: vi.fn(() => store.value) }));

import {
  RECEPCAO_PATH, captacaoAccess, hasRoutePermission, isAdminUser, normalizePermissionList, normalizeRoute, readPermissions, routeMatchesPermission,
} from "./routePermissions";

describe("routePermissions", () => {
  it("normaliza rotas e lista de permissões (strings e objetos path/link)", () => {
    expect(normalizeRoute(" /Captacao/ ")).toBe("/captacao");
    expect(normalizeRoute("")).toBe("/");
    expect(normalizePermissionList(["/Admin/", { path: "/operator" }, { link: "/x" }, { foo: 1 }, 3, null])).toEqual(["/admin", "/operator", "/x"]);
    expect(normalizePermissionList("nada")).toEqual([]);
    store.value = [{ path: "/Captacao" }];
    expect(readPermissions()).toEqual(["/captacao"]);
  });

  it("casa permissão filha com o menu pai, mas não o contrário", () => {
    expect(routeMatchesPermission("/admin", "/admin/totems")).toBe(true);
    expect(routeMatchesPermission("/admin/totems", "/admin")).toBe(false);
    expect(routeMatchesPermission("/", "/qualquer")).toBe(true);
  });

  it("aliases das rotas em português", () => {
    expect(hasRoutePermission("/operator", ["/operador"])).toBe(true);
    expect(hasRoutePermission("/admin", ["/administrador"])).toBe(true);
    expect(hasRoutePermission("/workflows", ["/fluxos"])).toBe(true);
    expect(hasRoutePermission("/quick-access", ["/acesso-rapido"])).toBe(true);
    expect(hasRoutePermission("/admin", ["/operator"])).toBe(false);
    expect(hasRoutePermission("/admin", [])).toBe(false);
  });

  describe("níveis da Captação", () => {
    it.each([["/captacao"], ["/capitacao"], ["/admin"], ["/administrador"]])("%s dá gestão e, por consequência, atendimento", (perm) => {
      expect(captacaoAccess([perm])).toEqual({ management: true, attendance: true });
      expect(hasRoutePermission("/captacao", [perm])).toBe(true);
      expect(hasRoutePermission("/captacao/atendimento", [perm])).toBe(true);
    });

    it.each([["/captacao/atendimento"], ["/capitacao/atendimento"]])("%s dá só atendimento (nunca a gestão)", (perm) => {
      expect(captacaoAccess([perm])).toEqual({ management: false, attendance: true });
      expect(hasRoutePermission("/captacao/atendimento", [perm])).toBe(true);
      expect(hasRoutePermission("/captacao", [perm])).toBe(false);
    });

    it("sem nenhuma rota de Captação não acessa nada; sem permissões idem", () => {
      expect(captacaoAccess(["/operator"])).toEqual({ management: false, attendance: false });
      expect(hasRoutePermission("/captacao/atendimento", ["/operator"])).toBe(false);
      expect(hasRoutePermission("/captacao", [])).toBe(false);
    });

    it("isAdminUser: só /admin ou /administrador exatos (nem Captação nem sub-rotas como /admin/totems)", () => {
      expect(isAdminUser(["/admin"])).toBe(true);
      expect(isAdminUser(["/administrador"])).toBe(true);
      expect(isAdminUser(["/captacao"])).toBe(false);
      expect(isAdminUser(["/captacao/atendimento"])).toBe(false);
      expect(isAdminUser(["/admin/totems"])).toBe(false);
      expect(isAdminUser([])).toBe(false);
      store.value = ["/administrador"];
      expect(isAdminUser()).toBe(true);
    });

    it("lê da sessão por padrão", () => {
      store.value = ["/capitacao/atendimento"];
      expect(captacaoAccess().management).toBe(false);
      expect(hasRoutePermission("/captacao/atendimento")).toBe(true);
    });
  });

  describe("Recepção", () => {
    it("só a permissão /recepcao libera a Recepção (e não a Captação)", () => {
      expect(hasRoutePermission(RECEPCAO_PATH, ["/recepcao"])).toBe(true);
      expect(hasRoutePermission("/captacao/atendimento", ["/recepcao"])).toBe(false);
      expect(hasRoutePermission("/captacao", ["/recepcao"])).toBe(false);
    });

    it.each([["/captacao/atendimento"], ["/capitacao/atendimento"], ["/captacao"], ["/admin"]])("%s (atendimento/gestão) libera a Recepção", (perm) => {
      expect(hasRoutePermission(RECEPCAO_PATH, [perm])).toBe(true);
    });

    it("sem permissão relevante não libera", () => {
      expect(hasRoutePermission(RECEPCAO_PATH, ["/operator", "/totem-selection"])).toBe(false);
      expect(hasRoutePermission(RECEPCAO_PATH, [])).toBe(false);
    });
  });
});
