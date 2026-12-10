import { describe, it, expect } from "vitest";
import { DEFAULT_EMBED, addDomain, buildEmbedCode, embedMailto, embedNote, embedParams, hostAllowed, isHex, startCode } from "./embedCode";

const BASE = "https://sga.exemplo.gov.br/";

describe("embedCode", () => {
  it("quadro (script): alvo, atributos e evento", () => {
    const code = buildEmbedCode({ ...DEFAULT_EMBED, color: "#0f766e" }, BASE);
    expect(code).toContain('<div id="sga-agendamento"></div>');
    expect(code).toContain('<script src="https://sga.exemplo.gov.br/embed.js" async');
    expect(code).toContain('data-cor="#0F766E"');
    expect(code).toContain('data-alvo="#sga-agendamento"');
    expect(code).toContain('data-largura="auto"');
    expect(code).toContain('data-inicio="todos"');
    expect(code).toContain("sga:agendamento-concluido");
    expect(buildEmbedCode({ ...DEFAULT_EMBED, events: false }, BASE)).not.toContain("sga:agendamento-concluido");
  });
  it("flutuante e botão do próprio site", () => {
    const f = buildEmbedCode({ ...DEFAULT_EMBED, format: "flutuante", position: "esquerda", buttonText: 'Agendar "já"' }, BASE);
    expect(f).toContain('data-posicao="esquerda"');
    expect(f).toContain('data-texto-botao="Agendar &quot;já&quot;"');
    expect(f).not.toContain("sga-agendamento");
    const b = buildEmbedCode({ ...DEFAULT_EMBED, format: "botao", buttonText: "<b>x</b>" }, BASE);
    expect(b).toContain("<button type=\"button\" data-sga-agendar>&lt;b&gt;x&lt;/b&gt;</button>");
  });
  it("iframe usa a rota de hash e a largura segura", () => {
    const code = buildEmbedCode({ ...DEFAULT_EMBED, kind: "iframe", width: "fixa", px: "99999" }, BASE);
    expect(code).toContain('src="https://sga.exemplo.gov.br/#/agendar/embed?');
    expect(code).toContain("cor=2563EB");
    expect(code).toContain("width: 2000px");
    expect(buildEmbedCode({ ...DEFAULT_EMBED, kind: "iframe", width: "fixa", px: "10" }, BASE)).toContain("width: 320px");
  });
  it("cor inválida cai na padrão; começar em", () => {
    expect(isHex("#12AB9f")).toBe(true);
    expect(isHex("12AB9f")).toBe(false);
    expect(embedParams({ ...DEFAULT_EMBED, color: "azul" }).cor).toBe("2563EB");
    expect(startCode({ start: "servico", serviceId: 7, agendaSlug: "" })).toBe("servico:7");
    expect(startCode({ start: "servico", serviceId: null, agendaSlug: "" })).toBe("todos");
    expect(startCode({ start: "agenda", serviceId: null, agendaSlug: "doacao-sangue" })).toBe("agenda:doacao-sangue");
    expect(startCode({ start: "agenda", serviceId: null, agendaSlug: "Ruim!" })).toBe("todos");
  });
  it("avisos, e-mail e domínios", () => {
    expect(embedNote({ kind: "iframe", format: "botao" }).warn).toBe(true);
    expect(embedNote({ kind: "script", format: "botao" }).warn).toBe(false);
    expect(decodeURIComponent(embedMailto("CODIGO", ["www.a.se.gov.br"]))).toContain("www.a.se.gov.br");
    expect(addDomain([], "HTTPS://Www.Exemplo.se.gov.br/x")).toEqual({ ok: true, list: ["www.exemplo.se.gov.br"] });
    expect(addDomain(["a.com.br"], "a.com.br")).toMatchObject({ ok: false });
    expect(addDomain([], "lixo")).toMatchObject({ ok: false });
  });
  it("autorização por host: exato e curinga (não cobre o domínio puro)", () => {
    expect(hostAllowed("www.fsph.se.gov.br", ["www.fsph.se.gov.br"])).toBe(true);
    expect(hostAllowed("x.saude.se.gov.br", ["*.saude.se.gov.br"])).toBe(true);
    expect(hostAllowed("saude.se.gov.br", ["*.saude.se.gov.br"])).toBe(false);
    expect(hostAllowed("evil-saude.se.gov.br", ["*.saude.se.gov.br"])).toBe(false);
    expect(hostAllowed("evil.com", ["www.fsph.se.gov.br"])).toBe(false);
    expect(hostAllowed("a.com", [])).toBe(false);
  });
});

describe("embedCode: empresa", () => {
  it("omite a empresa quando é a padrão e a inclui (data-empresa e ?empresa=) quando difere", () => {
    sessionStorage.clear();
    expect(embedParams(DEFAULT_EMBED).empresa).toBeUndefined();
    expect(buildEmbedCode(DEFAULT_EMBED, "https://sga.gov.br")).not.toContain("empresa");
    sessionStorage.setItem("sga_empresa", "acme");
    try {
      expect(embedParams(DEFAULT_EMBED).empresa).toBe("acme");
      expect(buildEmbedCode(DEFAULT_EMBED, "https://sga.gov.br")).toContain('data-empresa="acme"');
      expect(buildEmbedCode({ ...DEFAULT_EMBED, kind: "iframe" }, "https://sga.gov.br")).toContain("empresa=acme");
    } finally { sessionStorage.clear(); }
  });
});
