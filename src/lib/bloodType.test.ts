import { describe, expect, it } from "vitest";
import { corDoTipo, grupoAbo } from "./bloodType";

describe("grupoAbo", () => {
  it.each([["O-", "O"], ["AB+", "AB"], ["a+", "A"], ["B−", "B"], ["", "?"], [null, "?"], ["X+", "?"]])("%s -> %s", (t, g) => {
    expect(grupoAbo(t)).toBe(g);
  });
  it("cada grupo tem cor própria", () => {
    expect(new Set(["A", "B", "AB", "O"].map((g) => corDoTipo(g).bg)).size).toBe(4);
  });
});
