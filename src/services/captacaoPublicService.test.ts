import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn(), ApiError: class extends Error {} }));

import { apiClient } from "@/lib/apiClient";
import { captacaoPublicService, InvalidTokenError } from "./captacaoPublicService";
import { makeAppointment, makeBooking, makePublicAgenda, TOKEN } from "@/components/agendar/testFixtures";

const api = vi.mocked(apiClient);
beforeEach(() => api.mockReset());
afterEach(() => vi.restoreAllMocks());

const lastCall = () => api.mock.calls[api.mock.calls.length - 1] as unknown as [string, Record<string, unknown>];

describe("captacaoPublicService", () => {
  it("toda chamada vai com skipAuthRedirect e sem cookies", async () => {
    api.mockResolvedValue({ agendas: [], nextCursor: null });
    await captacaoPublicService.listAgendas();
    api.mockResolvedValue({ services: [], units: [] });
    await captacaoPublicService.getFilters();
    api.mockResolvedValue(makePublicAgenda());
    await captacaoPublicService.getAgenda("doacao-centro");
    api.mockResolvedValue({ timezone: "America/Sao_Paulo", from: "2026-11-10", to: "2026-11-12", days: [] });
    await captacaoPublicService.getAvailability("doacao-centro", "2026-11-10", "2026-11-12");
    api.mockResolvedValue(makeBooking());
    await captacaoPublicService.book("doacao-centro", { slotStart: "x", donor: { name: "Ana" }, answers: {}, consent: true, consentVersion: "G-3" });
    api.mockResolvedValue(makeAppointment());
    await captacaoPublicService.getAppointment(TOKEN);
    await captacaoPublicService.cancel(TOKEN);
    api.mockResolvedValue({ deleted: true });
    await captacaoPublicService.erase(TOKEN);
    api.mockResolvedValue({ appointment: makeAppointment(), alreadyConfirmed: false, emailStatus: "PENDING" });
    await captacaoPublicService.confirm(TOKEN);

    expect(api).toHaveBeenCalledTimes(9);
    for (const [url, init] of api.mock.calls as unknown as [string, Record<string, unknown>][]) {
      expect(url.startsWith("/api/public/captacao/")).toBe(true);
      expect(init.skipAuthRedirect).toBe(true);
      expect(init.credentials).toBe("omit");
    }
  });

  it("usa a empresa da URL (?empresa=) nas rotas escopadas e mantém /agendamentos/:token na raiz", async () => {
    sessionStorage.clear();
    window.location.hash = "#/agendar?empresa=acme";
    try {
      api.mockResolvedValue({ agendas: [], nextCursor: null });
      await captacaoPublicService.listAgendas();
      expect(lastCall()[0]).toBe("/api/public/captacao/e/acme/agendas");
      api.mockResolvedValue(makeAppointment());
      await captacaoPublicService.getAppointment(TOKEN);
      expect(lastCall()[0]).toBe(`/api/public/captacao/agendamentos/${TOKEN}`);
    } finally {
      window.location.hash = "";
      sessionStorage.clear();
    }
  });

  it("lista monta a query só com os filtros informados e o cursor", async () => {
    api.mockResolvedValue({ agendas: [], nextCursor: null });
    await captacaoPublicService.listAgendas({ serviceId: 3, unitId: undefined, limit: 12, cursor: "abc" });
    expect(lastCall()[0]).toBe("/api/public/captacao/e/padrao/agendas?serviceId=3&limit=12&cursor=abc");
    await captacaoPublicService.listAgendas();
    expect(lastCall()[0]).toBe("/api/public/captacao/e/padrao/agendas");
  });

  it("valida o contrato: resposta fora do formato vira erro sem vazar valores no log", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    api.mockResolvedValue({ agendas: [{ slug: 1, name: "Nome Secreto" }], nextCursor: null });
    await expect(captacaoPublicService.listAgendas()).rejects.toThrow(/formato esperado/);
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toContain("Nome Secreto");
    expect(logged).toContain("agendas.0.slug");
  });

  it("o token fica só no caminho; nunca em query, e o log de erro não o contém", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    api.mockResolvedValue({ lixo: true });
    await expect(captacaoPublicService.getAppointment(TOKEN)).rejects.toThrow();
    const [url, init] = lastCall();
    expect(url).toBe(`/api/public/captacao/agendamentos/${TOKEN}`);
    expect(url).not.toContain("?");
    expect(JSON.stringify(init)).not.toContain(TOKEN);
    expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN);
  });

  it("recusa token malformado antes de ir à rede", () => {
    expect(() => captacaoPublicService.getAppointment("curto")).toThrow(InvalidTokenError);
    expect(() => captacaoPublicService.cancel("../../admin")).toThrow(InvalidTokenError);
    expect(api).not.toHaveBeenCalled();
  });

  it("POST envia a ação certa por token", async () => {
    api.mockResolvedValue(makeAppointment({ status: "CANCELADO", cancelable: false }));
    await captacaoPublicService.cancel(TOKEN);
    expect(lastCall()[0]).toBe(`/api/public/captacao/agendamentos/${TOKEN}/cancelar`);
    expect(lastCall()[1].method).toBe("POST");
  });
});

describe("captacaoPublicService: cadastro de doador", () => {
  it("requestCode/verifyCode/eraseProfile fazem POST no corpo, sem PII na URL", async () => {
    api.mockResolvedValue({ ok: true });
    await captacaoPublicService.requestCode({ cpf: "52998224725", email: "a@b.com", purpose: "PREFILL", captchaToken: "t" });
    let [path, init] = lastCall();
    expect(path).toBe("/api/public/captacao/e/padrao/doadores/codigo");
    expect(path).not.toContain("52998224725");
    expect(init).toMatchObject({ method: "POST", credentials: "omit", skipAuthRedirect: true });
    expect(JSON.parse(init.body as string)).toEqual({ cpf: "52998224725", email: "a@b.com", purpose: "PREFILL", captchaToken: "t" });

    api.mockResolvedValue({ donor: { name: "Ana", phone: null, birthDate: "1990-01-02" } });
    await expect(captacaoPublicService.verifyCode({ cpf: "52998224725", email: "a@b.com", code: "123456" }))
      .resolves.toEqual({ name: "Ana", phone: null, birthDate: "1990-01-02" });
    [path, init] = lastCall();
    expect(path).toBe("/api/public/captacao/e/padrao/doadores/verificar");
    expect(init.skipAuthRedirect).toBe(true);

    api.mockResolvedValue({ erased: true });
    await captacaoPublicService.eraseProfile({ cpf: "52998224725", email: "a@b.com", code: "123456" });
    expect(lastCall()[0]).toBe("/api/public/captacao/e/padrao/doadores/excluir");
  });

  it("resposta fora do contrato é rejeitada sem vazar dado", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.mockResolvedValue({ donor: { name: 1 } });
    await expect(captacaoPublicService.verifyCode({ cpf: "52998224725", email: "a@b.com", code: "123456" })).rejects.toThrow();
  });
});

describe("captacaoPublicService: link da convocação (cv)", () => {
  it("getConvocacaoPrefill: GET escopado pela empresa com o token só no caminho", async () => {
    const resposta = { agendaSlug: "doacao-centro", prefill: { name: "Ana Souza", phone: "5579999990000", birthDate: "1990-01-02" } };
    api.mockResolvedValue(resposta);
    await expect(captacaoPublicService.getConvocacaoPrefill(TOKEN)).resolves.toEqual(resposta);
    const [path, init] = lastCall();
    expect(path).toBe(`/api/public/captacao/e/padrao/convocacao/${TOKEN}`);
    expect(init).toMatchObject({ credentials: "omit", skipAuthRedirect: true });
  });

  it("getConvocacaoPrefill: prefill vazio (doador fora do espelho) segue o contrato", async () => {
    api.mockResolvedValue({ agendaSlug: "doacao-centro", prefill: {} });
    await expect(captacaoPublicService.getConvocacaoPrefill(TOKEN)).resolves.toEqual({ agendaSlug: "doacao-centro", prefill: {} });
  });

  it("getConvocacaoPrefill: token mal formado é recusado sem ir à rede", async () => {
    await expect(captacaoPublicService.getConvocacaoPrefill("curto")).rejects.toThrow();
    await expect(captacaoPublicService.getConvocacaoPrefill(`${TOKEN}/../x`)).rejects.toThrow();
    expect(api).not.toHaveBeenCalled();
  });
});
