import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { captacaoPublicService } from "./captacaoPublicService";

/**
 * Cadastro de doador com o apiClient REAL e só o `fetch` simulado: confere o que realmente vai à rede (URL, método,
 * cabeçalhos, credenciais, corpo) e como as respostas do back (202, 200, 400 INVALID_CODE, 429, 503) viram retorno
 * ou ApiError, sem redirecionar ao login do SGA.
 */
const CPF = "52998224725";
const EMAIL = "joana@exemplo.com";
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

let fetchMock: ReturnType<typeof vi.fn>;
const sent = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, init, headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined };
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cadastro de doador: requisições reais ao fetch", () => {
  it("requestCode: POST /doadores/codigo, JSON no corpo, sem cookies, sem PII na URL e sem Authorization", async () => {
    fetchMock.mockResolvedValue(json({ ok: true }, 202));
    await expect(captacaoPublicService.requestCode({ cpf: CPF, email: EMAIL, purpose: "PREFILL", captchaToken: "tok" })).resolves.toEqual({ ok: true });
    const { url, init, headers, body } = sent();
    expect(url).toMatch(/\/api\/public\/captacao\/e\/padrao\/doadores\/codigo$/);
    expect(url).not.toContain(CPF);
    expect(url).not.toContain("joana");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("omit");
    expect(init.cache).toBe("no-store");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain("authorization");
    // Rotas públicas: só os cabeçalhos que o CORS público libera.
    expect(Object.keys(headers).sort()).toEqual(["Accept", "Content-Type"]);
    expect(body).toEqual({ cpf: CPF, email: EMAIL, purpose: "PREFILL", captchaToken: "tok" });
  });

  it("verifyCode: 200 {donor} vira o perfil; o corpo leva cpf/email/code e nada mais", async () => {
    fetchMock.mockResolvedValue(json({ donor: { name: "Joana Souza", phone: "11912345678", birthDate: "1990-05-20" } }));
    await expect(captacaoPublicService.verifyCode({ cpf: CPF, email: EMAIL, code: "482913" })).resolves.toEqual({
      name: "Joana Souza", phone: "11912345678", birthDate: "1990-05-20",
    });
    const { url, body } = sent();
    expect(url).toMatch(/\/doadores\/verificar$/);
    expect(body).toEqual({ cpf: CPF, email: EMAIL, code: "482913" });
  });

  it("eraseProfile: POST /doadores/excluir e {erased:true}", async () => {
    fetchMock.mockResolvedValue(json({ erased: true }));
    await expect(captacaoPublicService.eraseProfile({ cpf: CPF, email: EMAIL, code: "482913" })).resolves.toEqual({ erased: true });
    expect(sent().url).toMatch(/\/doadores\/excluir$/);
  });

  it("400 INVALID_CODE do back vira ApiError com status e code (sem redirecionar ao login)", async () => {
    fetchMock.mockResolvedValue(json({ error: "Código inválido ou expirado", code: "INVALID_CODE" }, 400));
    const err = await captacaoPublicService.verifyCode({ cpf: CPF, email: EMAIL, code: "000000" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: "INVALID_CODE" });
  });

  it("429 carrega Retry-After; 503 (recurso desligado) NÃO redireciona ao login (rota pública)", async () => {
    const href = window.location.href;
    fetchMock.mockResolvedValueOnce(json({ error: "Muitas tentativas" }, 429, { "retry-after": "120" }));
    const limited = await captacaoPublicService.requestCode({ cpf: CPF, email: EMAIL, purpose: "ERASE" }).catch((e) => e);
    expect(limited).toMatchObject({ status: 429, retryAfterSeconds: 120 });
    fetchMock.mockResolvedValueOnce(json({ error: "Agendamento indisponível no momento", code: "SERVICE_UNAVAILABLE" }, 503));
    const off = await captacaoPublicService.requestCode({ cpf: CPF, email: EMAIL, purpose: "PREFILL" }).catch((e) => e);
    expect(off).toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE" });
    expect(window.location.href).toBe(href);
  });

  it("resposta fora do contrato (perfil malformado) é rejeitada e o log NÃO traz o dado pessoal", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(json({ donor: { name: "Joana Souza", phone: 11912345678, birthDate: "20/05/1990" } }));
    await expect(captacaoPublicService.verifyCode({ cpf: CPF, email: EMAIL, code: "482913" })).rejects.toThrow(/formato esperado/);
    const logged = JSON.stringify(spy.mock.calls);
    for (const pii of ["Joana", "11912345678", "20/05/1990", CPF, EMAIL]) expect(logged).not.toContain(pii);
  });

  it("falha de rede (fetch rejeitado) não é ApiError e não vaza CPF/e-mail na mensagem", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const err = await captacaoPublicService.requestCode({ cpf: CPF, email: EMAIL, purpose: "PREFILL" }).catch((e) => e);
    expect(err).not.toBeInstanceOf(ApiError);
    expect(String(err.message)).not.toContain(CPF);
    expect(String(err.message)).not.toContain(EMAIL);
  });
});

describe("agendamento com saveProfile: corpo real do POST", () => {
  it("book envia saveProfile:true no JSON quando informado e não inventa a chave quando ausente", async () => {
    const booking = { appointment: { status: "PENDENTE_CONFIRMACAO", slotStart: "2026-11-12T12:30:00.000Z", slotDate: "2026-11-12", confirmExpiresAt: null, confirmable: false, cancelable: false, agenda: { slug: "a", name: "A", timezone: "America/Sao_Paulo", instructions: null } }, emailStatus: "PENDING", nextStep: "CHECK_EMAIL" };
    fetchMock.mockImplementation(async () => json(booking, 201));
    const base = { slotStart: "2026-11-12T12:30:00.000Z", donor: { name: "Ana", email: EMAIL, cpf: CPF }, answers: {}, consent: true as const, consentVersion: "G-1" };
    await captacaoPublicService.book("doacao-centro", { ...base, saveProfile: true });
    expect(sent().body.saveProfile).toBe(true);
    await captacaoPublicService.book("doacao-centro", base);
    expect("saveProfile" in sent().body).toBe(false);
  });
});
