import { describe, it, expect } from "vitest";
import { formatNameForSpeech } from "./speech";

describe("formatNameForSpeech", () => {
  it("converte caixa alta para Title Case com partículas minúsculas", () => {
    expect(formatNameForSpeech("MARIA DA SILVA")).toBe("Maria da Silva");
  });
  it("normaliza minúsculas, espaços e pontuação", () => {
    expect(formatNameForSpeech("  joão   pereira. ")).toBe("João Pereira");
  });
  it("mantém acentos", () => {
    expect(formatNameForSpeech("JOSÉ DOS ANJOS")).toBe("José dos Anjos");
  });
});
