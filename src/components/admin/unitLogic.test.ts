import { describe, it, expect } from "vitest";
import { EMPTY_ADDRESS, addressFromText, composeAddress, validateLogoFile, validateLogoUrl } from "./unitLogic";

describe("composeAddress", () => {
  it("junta os campos na ordem, pulando os vazios", () => {
    expect(composeAddress({ ...EMPTY_ADDRESS, addressLine: "Av. Tancredo Neves", addressNumber: "120", district: "Capúcho", city: "Aracaju", state: "SE", zip: "49060-100" }))
      .toBe("Av. Tancredo Neves, 120, Capúcho, Aracaju - SE, CEP 49060-100");
  });
  it("vazio vira null", () => expect(composeAddress(EMPTY_ADDRESS)).toBeNull());
  it("endereço antigo editado sem mexer volta igual", () => expect(composeAddress(addressFromText(" Av. Tancredo Neves, Aracaju "))).toBe("Av. Tancredo Neves, Aracaju"));
});

describe("logo", () => {
  it("aceita PNG, JPG e SVG até 2 MB", () => {
    expect(validateLogoFile({ type: "image/png", size: 1000 })).toBeNull();
    expect(validateLogoFile({ type: "image/svg+xml", size: 1000 })).toBeNull();
  });
  it("recusa outro tipo e arquivo grande", () => {
    expect(validateLogoFile({ type: "application/pdf", size: 10 })).toMatch(/PNG, JPG ou SVG/);
    expect(validateLogoFile({ type: "image/png", size: 3 * 1024 * 1024 })).toMatch(/2 MB/);
  });
  it("valida o endereço da logo", () => {
    expect(validateLogoUrl("")).toBeNull();
    expect(validateLogoUrl("https://exemplo.com/logo.png")).toBeNull();
    expect(validateLogoUrl("data:image/png;base64,AAAA")).toBeNull();
    expect(validateLogoUrl("javascript:alert(1)")).not.toBeNull();
    expect(validateLogoUrl("logo.png")).not.toBeNull();
  });
});
