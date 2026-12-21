import { describe, expect, it } from "vitest";
import { wsQuery } from "./useWebSocket";

describe("wsQuery", () => {
  it("sem nada => vazio", () => expect(wsQuery(null)).toBe(""));
  it("só user_id (sessão)", () => expect(wsQuery("7")).toBe("?user_id=7"));
  it("painel sem login", () => expect(wsQuery(null, { panelId: "3" })).toBe("?panelId=3"));
  it("ignora vazios/nulos e junta com user_id", () => {
    expect(wsQuery("7", { panelId: null, totemId: " ", ticketId: 12 })).toBe("?user_id=7&ticketId=12");
  });
  it("escapa valores", () => expect(wsQuery(null, { panelId: "1&x=2" })).toBe("?panelId=1%26x%3D2"));
});
