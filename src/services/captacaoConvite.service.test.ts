import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn(), ApiError: class extends Error { status = 0; constructor(m: string, s: number) { super(m); this.status = s; } } }));

import { apiClient } from "@/lib/apiClient";
import { captacaoService } from "./captacaoService";
import { captacaoPublicService } from "./captacaoPublicService";
import { INVITE_TOKEN, makeInviteOk, makePublicAgenda, makeBooking } from "@/components/agendar/testFixtures";

const api = vi.mocked(apiClient);
beforeEach(() => api.mockReset());
afterEach(() => vi.restoreAllMocks());

const invite = {
  enabled: true, url: "https://x.org/convite/a?c=T", shortUrl: "https://x.org/c/ABCD2345", shortCode: "ABCD2345",
  rotatedAt: null, partnerName: "Igreja", partnerEmailAvailable: true,
};

describe("captacaoService: convite (admin)", () => {
  it("lê, troca e envia por e-mail nas rotas certas", async () => {
    api.mockResolvedValue(invite);
    expect(await captacaoService.getCampaignInvite(3)).toEqual(invite);
    expect(api).toHaveBeenLastCalledWith("/api/admin/captacao/campanhas/3/convite", undefined);
    await captacaoService.rotateCampaignInvite(3);
    expect(api).toHaveBeenLastCalledWith("/api/admin/captacao/campanhas/3/convite/novo", { method: "POST" });
    api.mockResolvedValue({ queued: true });
    expect(await captacaoService.sendCampaignInviteEmail(3)).toEqual({ queued: true });
    expect(api).toHaveBeenLastCalledWith("/api/admin/captacao/campanhas/3/convite/enviar-email", { method: "POST" });
  });

  it("resposta fora do contrato é recusada sem logar o corpo", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    api.mockResolvedValue({ enabled: true, url: 5 });
    await expect(captacaoService.getCampaignInvite(3)).rejects.toThrow("não corresponde");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("5\"");
  });
});

describe("captacaoPublicService: convite", () => {
  const lastUrl = () => api.mock.calls[api.mock.calls.length - 1][0] as string;
  const lastInit = () => api.mock.calls[api.mock.calls.length - 1][1] as Record<string, unknown>;

  it("getInvite manda o token em ?c= e valida o contrato", async () => {
    api.mockResolvedValue(makeInviteOk());
    const r = await captacaoPublicService.getInvite("igreja-central", INVITE_TOKEN);
    expect(r.state).toBe("OK");
    expect(lastUrl()).toBe(`/api/public/captacao/e/padrao/convite/igreja-central?c=${INVITE_TOKEN}`);
    expect(lastInit()).toMatchObject({ skipAuthRedirect: true, credentials: "omit" });
    api.mockResolvedValue({ state: "CLOSED" });
    expect(await captacaoPublicService.getInvite("igreja-central", INVITE_TOKEN)).toEqual({ state: "CLOSED" });
  });

  it("token mal formado vira REPLACED sem ir à rede", async () => {
    expect(await captacaoPublicService.getInvite("x", "curto")).toEqual({ state: "REPLACED" });
    expect(await captacaoPublicService.getInvite("x", "")).toEqual({ state: "REPLACED" });
    expect(api).not.toHaveBeenCalled();
  });

  it("link curto: resolve {empresa,slug,token} (na raiz, sem /e/); código inválido dá 404 local", async () => {
    api.mockResolvedValue({ empresa: "padrao", slug: "igreja-central", token: INVITE_TOKEN });
    expect(await captacaoPublicService.resolveInviteShortCode("ABCD2345")).toEqual({ empresa: "padrao", slug: "igreja-central", token: INVITE_TOKEN });
    expect(lastUrl()).toBe("/api/public/captacao/convite-curto/ABCD2345");
    api.mockClear();
    await expect(captacaoPublicService.resolveInviteShortCode("../x")).rejects.toMatchObject({ status: 404 });
    expect(api).not.toHaveBeenCalled();
  });

  it("agenda, disponibilidade e POST levam o token (c / inviteToken); sem token nada é enviado", async () => {
    api.mockResolvedValue(makePublicAgenda());
    await captacaoPublicService.getAgenda("a", INVITE_TOKEN);
    expect(lastUrl()).toBe(`/api/public/captacao/e/padrao/agendas/a?c=${INVITE_TOKEN}`);
    await captacaoPublicService.getAgenda("a");
    expect(lastUrl()).toBe("/api/public/captacao/e/padrao/agendas/a");

    api.mockResolvedValue({ timezone: "America/Sao_Paulo", from: "2026-12-01", to: "2026-12-05", days: [] });
    await captacaoPublicService.getAvailability("a", "2026-12-01", "2026-12-05", INVITE_TOKEN);
    expect(lastUrl()).toBe(`/api/public/captacao/e/padrao/agendas/a/disponibilidade?from=2026-12-01&to=2026-12-05&c=${INVITE_TOKEN}`);

    api.mockResolvedValue(makeBooking());
    const input = { slotStart: "x", donor: { name: "Ana" }, answers: {}, consent: true as const, consentVersion: "G-3" };
    await captacaoPublicService.book("a", input, INVITE_TOKEN);
    expect(JSON.parse(lastInit().body as string)).toEqual({ ...input, inviteToken: INVITE_TOKEN });
    await captacaoPublicService.book("a", input);
    expect(JSON.parse(lastInit().body as string)).toEqual(input);
  });
});
