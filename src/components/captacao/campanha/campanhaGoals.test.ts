import { describe, expect, it } from "vitest";
import { bloodGoalsExceedDonors, bloodGoalsSum, FIRST_TIME_PCT_SUGGESTION } from "./campanhaGoals";
import { toForm } from "./campanhaLogic";

const form = (goalDonors: string, goals: Record<string, string> = {}) => {
  const f = toForm(null);
  return { goalDonors, goalByBloodType: { ...f.goalByBloodType, ...goals } };
};

describe("campanhaGoals", () => {
  it("soma as metas por tipo, ignorando vazios e inválidos", () => {
    expect(bloodGoalsSum(form("100"))).toBe(0);
    expect(bloodGoalsSum(form("100", { "A+": "40", "O-": "10", "B+": "x" }))).toBe(50);
  });

  it("avisa só quando a soma passa da meta de doadores", () => {
    expect(bloodGoalsExceedDonors(form("100", { "A+": "60", "O+": "41" }))).toEqual({ sum: 101, goal: 100 });
    expect(bloodGoalsExceedDonors(form("100", { "A+": "60", "O+": "40" }))).toBeNull();
    expect(bloodGoalsExceedDonors(form("", { "A+": "60" }))).toBeNull();
    expect(bloodGoalsExceedDonors(form("abc", { "A+": "60" }))).toBeNull();
  });

  it("sugestão de primeira vez", () => {
    expect(FIRST_TIME_PCT_SUGGESTION).toBe(30);
  });
});
