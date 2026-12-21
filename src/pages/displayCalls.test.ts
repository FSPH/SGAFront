import { describe, expect, it } from "vitest";
import { isAnnounceableCall } from "./displayCalls";

describe("isAnnounceableCall", () => {
  it("anuncia só senha chamada", () => {
    expect(isAnnounceableCall({ status: "called" })).toBe(true);
    expect(isAnnounceableCall({ status: "CHAMADO" })).toBe(true);
  });
  it("histórico (finalizada, ausente, em atendimento, espera) nunca anuncia", () => {
    for (const status of ["finished", "absent", "in_service", "waiting", "unfit", "", null, undefined]) {
      expect(isAnnounceableCall({ status })).toBe(false);
    }
  });
});
