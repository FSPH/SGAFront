import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { describeInviteError, whatsappInviteUrl } from "./campanhaInvite";

describe("whatsappInviteUrl", () => {
  it("abre wa.me sem número e leva mensagem + link codificados", () => {
    const u = new URL(whatsappInviteUrl("Mutirão & Cia", "https://x.org/convite/a?c=T_k-1"));
    expect(u.origin + u.pathname).toBe("https://wa.me/");
    const text = u.searchParams.get("text") ?? "";
    expect(text).toContain('"Mutirão & Cia"');
    expect(text.endsWith("https://x.org/convite/a?c=T_k-1")).toBe(true);
  });
});

describe("describeInviteError", () => {
  const api = (status: number, fields?: Record<string, string>) => new ApiError("detalhe do servidor com ?c=SEGREDO", status, undefined, fields);
  it.each([
    [api(400, { partnerEmail: "x" }), "email", /não tem e-mail do coordenador/],
    [api(409), "rotate", /não é de público fechado/],
    [api(429), "email", /Limite de e-mails/],
    [api(503), "email", /envio de e-mail está indisponível/],
    [api(503), "load", /Serviço indisponível/],
    [api(403), "load", /permissão/],
    [new Error("rede"), "load", /Não foi possível carregar/],
    [new Error("rede"), "rotate", /gerar um novo link/],
    [new Error("rede"), "email", /enviar o e-mail/],
  ] as const)("%#", (err, action, re) => {
    const msg = describeInviteError(err, action);
    expect(msg).toMatch(re);
    expect(msg).not.toContain("SEGREDO");
  });
});
