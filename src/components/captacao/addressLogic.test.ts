import { describe, it, expect } from "vitest";
import { BRAZIL_UFS } from "@/shared/captacaoCampanha";
import { addressErrors, isBrazilUf, type AddressValues } from "./addressLogic";

const LIMITS = { addressLine: 10, addressNumber: 3, addressComplement: 5, district: 5, city: 5 };
const blank: AddressValues = { addressLine: "", addressNumber: "", addressComplement: "", district: "", city: "", state: "", zip: "" };

describe("isBrazilUf", () => {
  it("aceita as 27 siglas, em qualquer caixa e com espaços nas pontas", () => {
    expect(BRAZIL_UFS).toHaveLength(27);
    for (const uf of BRAZIL_UFS) {
      expect(isBrazilUf(uf)).toBe(true);
      expect(isBrazilUf(` ${uf.toLowerCase()} `)).toBe(true);
    }
  });
  it("lista literal independente das 27 siglas (a paridade só compara constante com constante)", () => {
    const EXPECTED = [
      "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
      "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ];
    expect([...BRAZIL_UFS].sort()).toEqual([...EXPECTED].sort());
    for (const uf of EXPECTED) expect(isBrazilUf(uf), uf).toBe(true);
    // Siglas antigas/estrangeiras ou parecidas com as reais
    for (const s of ["BR", "GB", "FN", "SG", "MM", "RG", "S P", "S-P"]) expect(isBrazilUf(s), s).toBe(false);
  });
  it("recusa sigla inexistente, tamanho errado e vazio", () => {
    for (const s of ["ZZ", "XX", "SPP", "S", "", "  ", "S1"]) expect(isBrazilUf(s)).toBe(false);
  });
});

describe("addressErrors", () => {
  it("endereço vazio não tem erro (todos os campos são opcionais)", () => {
    expect(addressErrors(blank, LIMITS)).toEqual({});
  });
  it("acusa texto acima do limite, UF fora das 27 e CEP sem 8 dígitos", () => {
    expect(addressErrors({ ...blank, addressLine: "x".repeat(11), city: "y".repeat(6), state: "ZZ", zip: "123" }, LIMITS)).toEqual({
      addressLine: "Até 10 caracteres",
      city: "Até 5 caracteres",
      state: "Informe uma UF válida (ex.: SP, SE)",
      zip: "CEP deve ter 8 dígitos",
    });
  });
  it("UF minúscula válida e CEP com máscara passam", () => {
    expect(addressErrors({ ...blank, state: "se", zip: "49000-000", addressLine: "x".repeat(10) }, LIMITS)).toEqual({});
  });
});
