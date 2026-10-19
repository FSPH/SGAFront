import { describe, it, expect } from "vitest";
import { validateSettings, toNumbers, type SettingsFormValues } from "./settingsValidation";

const valid: SettingsFormValues = {
  default_max_operators: "1",
  occupancy_timeout_s: "90",
  idle_timeout_s: "600",
  idle_warning_s: "540",
};

describe("validateSettings", () => {
  it("aceita valores válidos e 0 para desabilitar a inatividade", () => {
    expect(validateSettings(valid)).toEqual({});
    expect(validateSettings({ ...valid, idle_timeout_s: "0", idle_warning_s: "0" })).toEqual({});
  });

  it("rejeita vazio, decimal e texto como não inteiro", () => {
    const errors = validateSettings({ default_max_operators: "", occupancy_timeout_s: "1.5", idle_timeout_s: "abc", idle_warning_s: "-" });
    expect(errors.default_max_operators).toMatch(/inteiro/);
    expect(errors.occupancy_timeout_s).toMatch(/inteiro/);
    expect(errors.idle_timeout_s).toMatch(/inteiro/);
    expect(errors.idle_warning_s).toMatch(/inteiro/);
  });

  it("valida limites", () => {
    expect(validateSettings({ ...valid, default_max_operators: "0" }).default_max_operators).toBeDefined();
    expect(validateSettings({ ...valid, default_max_operators: "101" }).default_max_operators).toBeDefined();
    expect(validateSettings({ ...valid, occupancy_timeout_s: "10" }).occupancy_timeout_s).toBeDefined();
    expect(validateSettings({ ...valid, idle_timeout_s: "30", idle_warning_s: "0" }).idle_timeout_s).toBeDefined();
  });

  it("exige aviso menor que o timeout de inatividade (quando habilitado)", () => {
    expect(validateSettings({ ...valid, idle_warning_s: "600" }).idle_warning_s).toMatch(/antes/);
    expect(validateSettings({ ...valid, idle_timeout_s: "0", idle_warning_s: "600" }).idle_warning_s).toBeUndefined();
  });
});

describe("toNumbers", () => {
  it("converte o formulário para números", () => {
    expect(toNumbers(valid)).toEqual({ default_max_operators: 1, occupancy_timeout_s: 90, idle_timeout_s: 600, idle_warning_s: 540 });
  });
});
