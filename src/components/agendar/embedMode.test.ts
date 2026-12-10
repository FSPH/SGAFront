import { describe, it, expect, afterEach } from "vitest";
import { DEFAULT_PARAMS, ancestorHost, embedAllowed, parentOrigin, parseEmbedParams, startPath, storeParams, storedParams } from "./embedMode";

afterEach(() => sessionStorage.clear());

describe("embedMode", () => {
  it("lê os parâmetros e descarta valores inválidos", () => {
    expect(parseEmbedParams("cor=0f766e&cantos=retos&fonte=padrao&cabecalho=nao&consulta=nao&inicio=servico:7&ff=Open%20Sans%2C%20sans-serif")).toEqual({ color: "#0F766E", corners: "retos", siteFont: false, header: false, consult: false, start: "servico:7", fontFamily: "Open Sans, sans-serif" });
    expect(parseEmbedParams("ff=a%3Bb%7B%7D").fontFamily).toBeNull();
    expect(parseEmbedParams("")).toEqual(DEFAULT_PARAMS);
    expect(parseEmbedParams("cor=javascript&cantos=x&inicio=http://evil")).toEqual(DEFAULT_PARAMS);
    expect(parseEmbedParams("cor=red;}body{display:none&inicio=agenda:../x").color).toBe("#2563EB");
  });
  it("rota do começar em", () => {
    expect(startPath("todos")).toBeNull();
    expect(startPath("servico:12")).toBe("/agendar?servico=12");
    expect(startPath("agenda:doacao-hemose")).toBe("/agendar/doacao-hemose");
  });
  it("guarda os parâmetros na sessão e relê validando", () => {
    expect(storedParams()).toEqual(DEFAULT_PARAMS);
    storeParams({ ...DEFAULT_PARAMS, color: "#7C3AED", header: false });
    expect(storedParams()).toMatchObject({ color: "#7C3AED", header: false });
    sessionStorage.setItem("sga_embed_params", "{lixo");
    expect(storedParams()).toEqual(DEFAULT_PARAMS);
  });
  it("host de quem incorpora: ancestorOrigins, senão referrer; fail-closed sem nenhum", () => {
    expect(ancestorHost({ location: { ancestorOrigins: ["https://WWW.fsph.se.gov.br"] }, document: { referrer: "" } })).toBe("www.fsph.se.gov.br");
    expect(ancestorHost({ location: {}, document: { referrer: "https://x.saude.se.gov.br/pagina?a=1" } })).toBe("x.saude.se.gov.br");
    expect(ancestorHost({ location: { ancestorOrigins: ["null"] }, document: { referrer: "" } })).toBeNull();
    expect(embedAllowed(null, ["www.fsph.se.gov.br"])).toBe(false);
    expect(embedAllowed("www.fsph.se.gov.br", ["www.fsph.se.gov.br"])).toBe(true);
    expect(embedAllowed("outro.com", ["www.fsph.se.gov.br"])).toBe(false);
    expect(embedAllowed("www.fsph.se.gov.br", [])).toBe(false);
  });
  it("origem do postMessage: a de quem incorpora quando se sabe", () => {
    expect(parentOrigin({ location: { ancestorOrigins: ["https://a.se.gov.br"] }, document: { referrer: "" } })).toBe("https://a.se.gov.br");
    expect(parentOrigin({ location: {}, document: { referrer: "https://b.se.gov.br/x" } })).toBe("https://b.se.gov.br");
    expect(parentOrigin({ location: {}, document: { referrer: "" } })).toBe("*");
  });
});
