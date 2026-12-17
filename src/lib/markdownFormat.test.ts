import { describe, it, expect } from "vitest";
import { applyFormat } from "./markdownFormat";

describe("applyFormat", () => {
  it("negrito envolve a seleção e mantém a seleção no miolo", () => {
    expect(applyFormat("bold", "ola mundo", 4, 9)).toEqual({ value: "ola **mundo**", selStart: 6, selEnd: 11 });
  });

  it("sem seleção insere marcador com texto de exemplo selecionado", () => {
    expect(applyFormat("italic", "", 0, 0)).toEqual({ value: "*texto*", selStart: 1, selEnd: 6 });
  });

  it("repetir o comando desfaz (seleção com ou sem os marcadores)", () => {
    expect(applyFormat("bold", "ola **mundo**", 4, 13)).toEqual({ value: "ola mundo", selStart: 4, selEnd: 9 });
    expect(applyFormat("bold", "ola **mundo**", 6, 11)).toEqual({ value: "ola mundo", selStart: 4, selEnd: 9 });
  });

  it("lista: prefixa todas as linhas da seleção e desfaz quando todas já são item", () => {
    const on = applyFormat("list", "a\nb\nc", 0, 3)!;
    expect(on.value).toBe("- a\n- b\nc");
    expect(applyFormat("list", on.value, 0, on.value.length - 2)!.value).toBe("a\nb\nc");
  });

  it("lista no meio do texto só mexe na linha do cursor", () => {
    expect(applyFormat("list", "x\ny\nz", 3, 3)!.value).toBe("x\n- y\nz");
  });

  it("link: usa a seleção como texto e seleciona a URL para digitar", () => {
    const r = applyFormat("link", "veja o site", 7, 11)!;
    expect(r.value).toBe("veja o [site](https://)");
    expect(r.value.slice(r.selStart, r.selEnd)).toBe("https://");
  });

  it("não estoura o limite de caracteres do campo", () => {
    expect(applyFormat("bold", "abcde", 0, 5, 6)).toBeNull();
    expect(applyFormat("bold", "abcde", 0, 5, 9)).not.toBeNull();
    // desfazer sempre é permitido, mesmo no limite
    expect(applyFormat("bold", "**abc**", 0, 7, 7)).not.toBeNull();
  });
});
