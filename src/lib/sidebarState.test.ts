import { describe, it, expect, beforeEach } from "vitest";
import { applySidebarWidth, loadSidebarState, parseSidebarState, saveSidebarState, serializeSidebarState, SIDEBAR_KEY } from "./sidebarState";

beforeEach(() => { window.localStorage.clear(); document.documentElement.style.removeProperty("--sidebar-w"); });

describe("sidebarState", () => {
  it("ida e volta do estado salvo", () => {
    const s = { collapsed: true, closed: { Captação: true } };
    expect(parseSidebarState(serializeSidebarState(s))).toEqual(s);
    saveSidebarState(s);
    expect(loadSidebarState()).toEqual(s);
  });

  it.each([null, "", "não é json", "[]", "null", '{"recolhido":"sim","fechados":5}'])("valor inválido (%s) cai no padrão", (raw) => {
    expect(parseSidebarState(raw)).toEqual({ collapsed: false, closed: {} });
  });

  it("ignora grupos que não estão marcados como fechados", () => {
    expect(parseSidebarState('{"recolhido":false,"fechados":{"A":true,"B":false,"C":"x"}}').closed).toEqual({ A: true });
  });

  it("localStorage indisponível não quebra", () => {
    window.localStorage.setItem(SIDEBAR_KEY, "{");
    expect(loadSidebarState()).toEqual({ collapsed: false, closed: {} });
  });

  it("largura reservada nas páginas acompanha o estado", () => {
    applySidebarWidth(false);
    expect(document.documentElement.style.getPropertyValue("--sidebar-w")).toBe("15rem");
    applySidebarWidth(true);
    expect(document.documentElement.style.getPropertyValue("--sidebar-w")).toBe("4.75rem");
  });
});
