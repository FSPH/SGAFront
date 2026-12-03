import { describe, it, expect } from "vitest";
import { DATA_PANES, paneOfFirstError } from "./agendaDataPanes";

describe("paneOfFirstError", () => {
  it.each([
    [{ name: "x" }, "general"], [{ slotCapacity: "x" }, "capacity"], [{ minAge: "x" }, "audience"],
    [{ "requiredFields.cpf": "x" }, "audience"], [{ confirmRequestBody: "x" }, "email"], [{ donorEmailMode: "x" }, "email"], [{ status: "x" }, "status"],
  ])("%j abre a seção %s", (errors, pane) => {
    expect(paneOfFirstError(errors as Record<string, string>)).toBe(pane);
  });

  it("vários erros: vale o primeiro na ordem visual da tela", () => {
    expect(paneOfFirstError({ status: "x", slug: "x", slotCapacity: "x" })).toBe("general");
  });

  it("sem erro ou campo desconhecido cai nos dados gerais", () => {
    expect(paneOfFirstError({})).toBe("general");
    expect(paneOfFirstError({ campoNovo: "x" })).toBe("general");
  });

  it("as cinco seções do protótipo, na ordem", () => {
    expect(DATA_PANES.map((p) => p.label)).toEqual(["Dados gerais", "Capacidade", "Público e dados", "E-mail e confirmação", "Situação"]);
  });
});
