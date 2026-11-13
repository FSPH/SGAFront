import { describe, expect, it } from "vitest";
import { CAMPANHA_CSV_HEADER, campanhaCsvFilename, campanhasToCsvRows, csvCell, toCsv } from "./campanhaExport";
import { makeCampanha } from "./testFixtures";

const NOW = new Date(2026, 10, 11, 15, 0, 0); // hora local: o carimbo do arquivo usa a data local

describe("csvCell", () => {
  it("escapa aspas, separador e quebras de linha", () => {
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("simples")).toBe("simples");
  });
  it("neutraliza fórmula em texto, mas preserva número negativo", () => {
    for (const s of ["=1+1", "+1", "-1", "@SOMA(A1)", "\tx", "\rx"]) expect(csvCell(s).replace(/^"|"$/g, "")).toMatch(/^'/);
    for (const s of [" =cmd", "\n=1+1", " @x", "​+1", "-x"]) expect(csvCell(s).replace(/^"|"$/g, "")).toMatch(/^'/);
    expect(csvCell(" =cmd")).toBe("' =cmd");
    expect(csvCell(" @x")).toBe("' @x");
    expect(csvCell("-x")).toBe("'-x");
    expect(csvCell("\n=1+1")).toBe("\"'\n=1+1\"");
    expect(csvCell(-1.5)).toBe("-1,5");
    expect(csvCell("texto = ok")).toBe("texto = ok");
    expect(csvCell("texto = ok")).toBe("texto = ok");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(1.5)).toBe("1,5");
    expect(csvCell(Number.NaN)).toBe("");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
});

describe("toCsv", () => {
  it("usa BOM, ; e CRLF", () => {
    expect(toCsv([["a", 1], ["b", null]])).toBe("﻿a;1\r\nb;\r\n");
  });
});

describe("campanhasToCsvRows", () => {
  it("monta cabeçalho e linha com agregados", () => {
    const [head, row] = campanhasToCsvRows([makeCampanha()], NOW);
    expect(head).toEqual([...CAMPANHA_CSV_HEADER]);
    expect(row).toHaveLength(head.length);
    expect(row.slice(0, 6)).toEqual(["Mutirão de Verão", "MUTIRAO-VERAO", "Ativa", "2026-11-01", "2026-11-30", "America/Sao_Paulo"]);
    expect(row[head.indexOf("Meta O-")]).toBe(40);
    expect(row[head.indexOf("Meta B+")]).toBeNull();
    expect(row[head.indexOf("Compareceram")]).toBe(150);
    expect(row[head.indexOf("% da meta de doadores")]).toBe(50);
    expect(row[head.indexOf("Taxa de comparecimento (%)")]).toBe(97);
  });
  it("não inclui dado pessoal, contato nem endereço", () => {
    const csv = toCsv(campanhasToCsvRows([makeCampanha({ partner: { id: 1, name: "Parceiro Secreto", active: true }, addressLine: "Rua Privada", internalNotes: "nota" })], NOW));
    for (const leak of ["Parceiro Secreto", "Rua Privada", "nota", "Praça Central", "01001000"]) expect(csv).not.toContain(leak);
  });
  it("proteje nome iniciado por =", () => {
    expect(toCsv(campanhasToCsvRows([makeCampanha({ name: "=HYPERLINK(1)" })], NOW))).toContain("'=HYPERLINK(1)");
  });
});

describe("campanhaCsvFilename", () => {
  it("inclui código e data; sanitiza", () => {
    expect(campanhaCsvFilename("MUT/../1", NOW)).toBe("campanha-MUT1-20261111.csv");
    expect(campanhaCsvFilename("A".repeat(100), NOW)).toBe(`campanha-${"A".repeat(64)}-20261111.csv`);
    expect(campanhaCsvFilename(null, NOW)).toBe("campanhas-20261111.csv");
    expect(campanhaCsvFilename(null, new Date(2026, 10, 11, 23, 30))).toBe("campanhas-20261111.csv");
  });
});
