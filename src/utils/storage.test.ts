import { describe, expect, it } from "vitest";
import { clearSessionCache } from "./storage";

describe("clearSessionCache", () => {
  it("limpa o cache de sessão e todos os rascunhos de campanha (logout)", () => {
    sessionStorage.setItem("_upf", "{}");
    localStorage.setItem("acorde:campanha-draft:v1:9", "x");
    localStorage.setItem("outra", "y");
    clearSessionCache();
    expect(sessionStorage.getItem("_upf")).toBeNull();
    expect(localStorage.getItem("acorde:campanha-draft:v1:9")).toBeNull();
    expect(localStorage.getItem("outra")).toBe("y");
    localStorage.removeItem("outra");
  });
});
