import { describe, it, expect } from "vitest";
import { servicesCount, servicesText, totemUrl, unitServices } from "./totemLogic";

describe("totemLogic", () => {
  it("link do totem", () => expect(totemUrl("https://sga.org", { id: 4, unit_id: 2 })).toBe("https://sga.org/#/totem/2?totemId=4"));
  it("serviços da unidade só ativos", () => {
    const sv = [{ id: 1, unit_id: 1, is_active: 1 }, { id: 2, unit_id: 1, is_active: 0 }, { id: 3, unit_id: 2, is_active: 1 }] as never;
    expect(unitServices(sv, 1).map((s) => s.id)).toEqual([1]);
  });
  it("texto dos serviços", () => {
    const sv = [{ id: 1, name: "Doação" }, { id: 2, name: "Cadastro" }];
    expect(servicesText([], sv)).toBe("Todos os serviços da unidade");
    expect(servicesText(undefined, sv)).toBe("Todos os serviços da unidade");
    expect(servicesText([1, 2], sv)).toBe("Doação, Cadastro");
    expect(servicesText([9], sv)).toBe("Nenhum serviço");
  });
  it("contagem", () => {
    expect(servicesCount(true, 0, 5)).toBe("Todos");
    expect(servicesCount(false, 2, 5)).toBe("2 de 5");
  });
});
