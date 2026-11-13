import { describe, it, expect } from "vitest";
import { SCHEDULED_PRIORITY_CODE, isSystemPriority, offerablePriorities, prioritiesForService } from "./priorityTypes";

describe("priorityTypes", () => {
  it("o totem não oferece o tipo 'scheduled' ao cidadão", () => {
    const types = [{ code: "IDOSO" }, { code: SCHEDULED_PRIORITY_CODE }, { code: "GESTANTE" }];
    expect(offerablePriorities(types).map((t) => t.code)).toEqual(["IDOSO", "GESTANTE"]);
  });

  it("identifica tipos do sistema", () => {
    expect(isSystemPriority("scheduled")).toBe(true);
    expect(isSystemPriority("SCHEDULED")).toBe(true);
    expect(isSystemPriority("IDOSO")).toBe(false);
    expect(isSystemPriority(undefined)).toBe(false);
  });

  it("prioritiesForService: sem critério vale todos; com critério (CSV) só os listados", () => {
    const types = [{ code: "IDOSO" }, { code: "GESTANTE" }, { code: "PCD" }];
    expect(prioritiesForService(types, null)).toEqual(types);
    expect(prioritiesForService(types, { priority_criteria: null })).toEqual(types);
    expect(prioritiesForService(types, { priority_criteria: "IDOSO, PCD" }).map((t) => t.code)).toEqual(["IDOSO", "PCD"]);
  });
});
