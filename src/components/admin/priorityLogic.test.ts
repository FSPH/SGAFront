import { describe, it, expect } from "vitest";
import { deleteCopy, levelHint, searchIcons, sortPriorities, usageCount, usageText, validatePriority } from "./priorityLogic";

const ok = { name: "Gestante", code: "GESTANTE", level: "2", order: "3", description: "", icon: "baby" };

describe("priorityLogic", () => {
  it("uso por serviço ignora caixa e espaços", () => {
    const sv = [{ priority_criteria: "IDOSO, gestante" }, { priority_criteria: "pcd" }, { priority_criteria: null }];
    expect(usageCount("GESTANTE", sv)).toBe(1);
    expect(usageCount("idoso", sv)).toBe(1);
    expect(usageCount("LACTANTE", sv)).toBe(0);
    expect(usageText(0)).toMatch(/não aparece no totem/);
    expect(usageText(1)).toBe("Aceita em 1 serviço.");
    expect(usageText(4)).toBe("Aceita em 4 serviços.");
  });
  it("dica do nível", () => {
    expect(levelHint(1)).toBe("Chamada antes dos níveis 0. No mesmo nível, vale a ordem de chegada.");
    expect(levelHint(3)).toBe("Chamada antes dos níveis 2, 1 e 0. No mesmo nível, vale a ordem de chegada.");
    expect(levelHint(0)).toMatch(/1 em diante/);
  });
  it("validação do formulário", () => {
    expect(validatePriority(ok, ["IDOSO"])).toEqual({});
    expect(validatePriority({ ...ok, name: "a" }, [])).toHaveProperty("name");
    expect(validatePriority({ ...ok, code: "" }, [])).toHaveProperty("code");
    expect(validatePriority({ ...ok, code: "COM ESPACO" }, [])).toHaveProperty("code");
    expect(validatePriority({ ...ok, code: "idoso" }, ["IDOSO"])).toHaveProperty("code");
    expect(validatePriority({ ...ok, code: "IDOSO" }, ["IDOSO"], "idoso")).toEqual({}); // o próprio código na edição
    expect(validatePriority({ ...ok, level: "0" }, [])).toHaveProperty("level");
    expect(validatePriority({ ...ok, level: "100" }, [])).toHaveProperty("level");
    expect(validatePriority({ ...ok, order: "-1" }, [])).toHaveProperty("order");
  });
  it("exclusão", () => {
    expect(deleteCopy(0)).toEqual({ inUse: false, text: "Ela não está em uso. Esta ação não pode ser desfeita." });
    expect(deleteCopy(2)).toMatchObject({ inUse: true });
    expect(deleteCopy(2).text).toMatch(/2 serviços/);
  });
  it("ordem do totem e busca de ícones em português", () => {
    expect(sortPriorities([{ name: "B", display_order: 2 }, { name: "A", display_order: 1 }] as never).map((p) => p.name)).toEqual(["A", "B"]);
    const names = ["heart", "baby", "hand-heart", "user", "users"];
    expect(searchIcons(names, "coração")).toEqual(["heart", "hand-heart"]);
    expect(searchIcons(names, "bebê")).toEqual(["baby"]);
    expect(searchIcons(names, "")).toEqual(names);
    expect(searchIcons(names, "xyz")).toEqual([]);
  });
});
