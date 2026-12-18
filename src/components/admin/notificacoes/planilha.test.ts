import { describe, expect, it } from "vitest";
import { isXlsx, rowsToCsv } from "./planilha";

describe("planilha", () => {
  it("converte linhas em CSV com ;, números como texto, escapando separadores e ignorando linhas vazias", () => {
    expect(rowsToCsv([["telefone", "nome"], [82999998888, "Ana; Souza"], [null, null], ["a@b.com", 'Di "Dé"']])).toBe(
      'telefone;nome\n82999998888;"Ana; Souza"\na@b.com;"Di ""Dé"""',
    );
  });
  it("CSV colado inteiro numa coluna (email;nome por célula) vira linhas normais", () => {
    expect(rowsToCsv([["email;nome"], ["a@b.com;Ana Souza"], ["c@d.com"]])).toBe("email;nome\na@b.com;Ana Souza\nc@d.com");
  });
  it("reconhece .xlsx", () => {
    expect(isXlsx(new File([""], "Lista.XLSX"))).toBe(true);
    expect(isXlsx(new File([""], "a.csv"))).toBe(false);
  });
});
