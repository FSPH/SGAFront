import { describe, it, expect } from "vitest";
import { formatPhone, onlyDigits, parsePhoneEntries } from "./phone";

describe("formatPhone", () => {
  it("remove o 55 e formata celular e fixo", () => {
    expect(formatPhone("5582999998888")).toBe("(82) 99999-8888");
    expect(formatPhone("558233334444")).toBe("(82) 3333-4444");
    expect(formatPhone("82999998888")).toBe("(82) 99999-8888");
  });
  it("não confunde DDD 55 com o DDI e devolve o valor fora do padrão", () => {
    expect(formatPhone("55999998888")).toBe("(55) 99999-8888");
    expect(formatPhone("123")).toBe("123");
  });
  it("onlyDigits", () => expect(onlyDigits("(82) 99999-8888")).toBe("82999998888"));
});

describe("parsePhoneEntries", () => {
  it("lê telefone com nome depois, por linha", () => {
    expect(parsePhoneEntries("82 99999-8888, Ana Souza\n(82) 98888-7777")).toEqual([
      { telefone: "82999998888", nome: "Ana Souza" },
      { telefone: "82988887777" },
    ]);
  });
  it("aceita 'Nome <telefone>' e nome antes do telefone", () => {
    expect(parsePhoneEntries("Bruno Lima <82988887777>\nCarla; 82977776666")).toEqual([
      { telefone: "82988887777", nome: "Bruno Lima" },
      { telefone: "82977776666", nome: "Carla" },
    ]);
  });
  it("não leva o nome de uma linha para o telefone da outra e ignora linhas vazias", () => {
    expect(parsePhoneEntries("Dani\n\n82 97777-6666")).toEqual([{ telefone: "82977776666" }]);
    expect(parsePhoneEntries("   \n")).toEqual([]);
  });
  it("vários telefones na mesma linha, sem nomes", () => {
    expect(parsePhoneEntries("82999998888, 82988887777")).toEqual([{ telefone: "82999998888" }, { telefone: "82988887777" }]);
  });
});
