import { describe, it, expect, vi, afterEach } from "vitest";
import { assinaturaService } from "./assinaturaService";

afterEach(() => vi.unstubAllGlobals());

const respond = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      })
    )
  );

describe("assinaturaService.getAssinatura", () => {
  it("retorna o estado da assinatura", async () => {
    const payload = {
      estado: "ATIVA",
      trial: false,
      modulos: [{ code: "mod_a", nome: "Módulo A", precoCentavos: 5000 }],
      temAssinatura: true,
    };
    respond(200, payload);
    const result = await assinaturaService.getAssinatura();
    expect(result.estado).toBe("ATIVA");
    expect(result.modulos).toHaveLength(1);
    expect(result.temAssinatura).toBe(true);
  });

  it("lança ApiError em 403", async () => {
    respond(403, { error: "Forbidden", code: "FORBIDDEN" });
    await expect(assinaturaService.getAssinatura()).rejects.toMatchObject({ status: 403 });
  });
});

describe("assinaturaService.getFaturas", () => {
  it("retorna lista de faturas", async () => {
    respond(200, {
      items: [
        { id: "inv_1", data: "2026-11-01", valorCentavos: 9900, status: "pago" },
        { id: "inv_2", data: "2026-10-01", valorCentavos: 9900, status: "pendente" },
      ],
    });
    const faturas = await assinaturaService.getFaturas();
    expect(faturas).toHaveLength(2);
    expect(faturas[0].status).toBe("pago");
  });
});

describe("assinaturaService.getModulos", () => {
  it("retorna catálogo de módulos", async () => {
    respond(200, {
      items: [
        { code: "mod_a", nome: "Módulo A", precoCentavos: 5000, is_active: true },
      ],
    });
    const modulos = await assinaturaService.getModulos();
    expect(modulos[0].code).toBe("mod_a");
  });
});

describe("assinaturaService.postCheckout", () => {
  it("retorna URL do Stripe", async () => {
    respond(200, { url: "https://checkout.stripe.com/xxx" });
    const result = await assinaturaService.postCheckout({ modulos: ["mod_a"], metodo: "cartao" });
    expect(result.url).toContain("stripe.com");
  });
});

describe("assinaturaService.postPortal", () => {
  it("retorna URL do portal", async () => {
    respond(200, { url: "https://billing.stripe.com/portal/xxx" });
    const result = await assinaturaService.postPortal();
    expect(result.url).toContain("billing.stripe.com");
  });
});

describe("assinaturaService.previewModulos", () => {
  it("retorna prévia de cobrança", async () => {
    respond(200, { cobrancaImediataCentavos: 1500, novoMensalCentavos: 9900 });
    const result = await assinaturaService.previewModulos({ modulos: ["mod_a"] });
    expect(result.cobrancaImediataCentavos).toBe(1500);
    expect(result.novoMensalCentavos).toBe(9900);
  });
});

describe("assinaturaService.updateModulos", () => {
  it("não lança em 200", async () => {
    respond(200, {});
    await expect(assinaturaService.updateModulos({ modulos: ["mod_a"] })).resolves.not.toThrow();
  });
});
