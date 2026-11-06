import { describe, it, expect, vi, afterEach } from "vitest";
import { apiClient, ApiError, redactUrlForLog } from "./apiClient";

afterEach(() => vi.unstubAllGlobals());

const respond = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } })));

describe("apiClient: ApiError", () => {
  it("expõe o Retry-After das respostas 429", async () => {
    respond(429, { error: "Muitas requisições", code: "RATE_LIMITED" }, { "Retry-After": "90" });
    const err = (await apiClient("/api/public/captacao/agendas", { skipAuthRedirect: true }).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(429);
    expect(err.retryAfterSeconds).toBe(90);
  });

  it("sem Retry-After o campo fica indefinido", async () => {
    respond(409, { error: "x", code: "ALREADY_BOOKED" });
    const err = (await apiClient("/x", { skipAuthRedirect: true }).catch((e: unknown) => e)) as ApiError;
    expect(err.retryAfterSeconds).toBeUndefined();
    expect(err.code).toBe("ALREADY_BOOKED");
  });

  it("skipAuthRedirect: 503 não redireciona ao login", async () => {
    respond(503, { error: "indisponível", code: "CAPTCHA_UNAVAILABLE" });
    const before = window.location.href;
    await apiClient("/x", { skipAuthRedirect: true }).catch(() => {});
    expect(window.location.href).toBe(before);
  });
});

describe("apiClient: redação do token em /api/public/", () => {
  const TOKEN = "abcdEFGH1234_-abcdEFGH1234abcdEFGH1234";

  it("redactUrlForLog troca segmentos longos por [token] e remove a query", () => {
    expect(redactUrlForLog(`/api/public/captacao/agendamentos/${TOKEN}/cancelar?x=1`)).toBe("/api/public/captacao/agendamentos/[token]/cancelar");
    expect(redactUrlForLog("/api/public/captacao/agendas/doacao-sangue")).toBe("/api/public/captacao/agendas/doacao-sangue");
    expect(redactUrlForLog("/api/outra/rota/abcdEFGH1234_-abcdEFGH1234")).toBe("/api/outra/rota/abcdEFGH1234_-abcdEFGH1234");
  });

  it("resposta não-JSON não vaza o token no console nem na mensagem", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 502, headers: { "content-type": "text/html" } })));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = (await apiClient(`/api/public/captacao/agendamentos/${TOKEN}`, { skipAuthRedirect: true }).catch((e: unknown) => e)) as Error;
    expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN);
    expect(spy.mock.calls[0][0]).toContain("[token]");
    expect(err.message).not.toContain(TOKEN);
    spy.mockRestore();
  });

  it("JSON inválido não vaza o token na mensagem", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{bad", { status: 200, headers: { "content-type": "application/json" } })));
    const err = (await apiClient(`/api/public/captacao/agendamentos/${TOKEN}`, { skipAuthRedirect: true }).catch((e: unknown) => e)) as Error;
    expect(err.message).toContain("[token]");
    expect(err.message).not.toContain(TOKEN);
  });
});
