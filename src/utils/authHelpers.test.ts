import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { logoutRedirect, registerBeforeLogout } from "./authHelpers";

const originalLocation = window.location;
let redirects: string[];
let order: string[];

beforeEach(() => {
  redirects = [];
  order = [];
  sessionStorage.setItem("_upf", JSON.stringify({ user: { id: 7 } }));
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...originalLocation, hostname: "localhost", set href(v: string) { order.push("redirect"); redirects.push(v); } },
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
});

afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("logoutRedirect / registerBeforeLogout", () => {
  it("aguarda handler assíncrono ANTES de limpar a sessão e redirecionar", async () => {
    let storageDuringHandler: string | null = "unset";
    const off = registerBeforeLogout(async () => {
      await new Promise((r) => setTimeout(r, 20));
      storageDuringHandler = sessionStorage.getItem("_upf"); // token/id ainda disponíveis
      order.push("handler");
    });

    await logoutRedirect();
    off();

    expect(storageDuringHandler).not.toBeNull();
    expect(order).toEqual(["handler", "redirect"]);
    expect(sessionStorage.getItem("_upf")).toBeNull();
    expect(redirects).toHaveLength(1);
  });

  it("handler que lança erro não impede o logout (allSettled)", async () => {
    const off = registerBeforeLogout(() => { throw new Error("falha ao liberar"); });
    await logoutRedirect();
    off();
    expect(redirects).toHaveLength(1);
    expect(sessionStorage.getItem("_upf")).toBeNull();
  });

  it("handler travado: segue o logout após o timeout de 2s", async () => {
    vi.useFakeTimers();
    const off = registerBeforeLogout(() => new Promise<void>(() => {}));
    const p = logoutRedirect();
    await vi.advanceTimersByTimeAsync(1_900);
    expect(redirects).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    await p;
    off();
    expect(redirects).toHaveLength(1);
  });

  it("runHandlers:false (sessão inválida) não executa handlers", async () => {
    const handler = vi.fn();
    const off = registerBeforeLogout(handler);
    await logoutRedirect({ runHandlers: false });
    off();
    expect(handler).not.toHaveBeenCalled();
    expect(redirects).toHaveLength(1);
  });

  it("unregister remove o handler", async () => {
    const handler = vi.fn();
    registerBeforeLogout(handler)();
    await logoutRedirect();
    expect(handler).not.toHaveBeenCalled();
  });
});
