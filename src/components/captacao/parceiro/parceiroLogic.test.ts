import { describe, it, expect } from "vitest";
import { toParceiroForm, toParceiroPayload, validateParceiroForm, type ParceiroFormValues } from "./parceiroLogic";

const valid = (p: Partial<ParceiroFormValues> = {}): ParceiroFormValues => ({ ...toParceiroForm(null, { name: "Escola Estadual" }), ...p });

describe("validateParceiroForm — UF", () => {
  it("UF inexistente é recusada", () => {
    expect(validateParceiroForm(valid({ state: "ZZ" })).state).toBe("Informe uma UF válida (ex.: SP, SE)");
  });
  it("UF minúscula é aceita e vai normalizada no corpo", () => {
    const f = valid({ state: "se" });
    expect(validateParceiroForm(f)).toEqual({});
    expect(toParceiroPayload(f).state).toBe("SE");
  });
  it("UF vazia é opcional", () => {
    expect(validateParceiroForm(valid({ state: "" })).state).toBeUndefined();
  });
});
