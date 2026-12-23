import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiClient", async (orig) => ({ ...(await orig<typeof import("@/lib/apiClient")>()), apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { notificacoesWhatsappService as svc } from "./notificacoesWhatsappService";

const B = "/api/admin/captacao/notificacoes-internas/whatsapp";
const api = vi.mocked(apiClient);
beforeEach(() => { api.mockReset(); vi.spyOn(console, "error").mockImplementation(() => undefined); });

const CONFIG = { enabled: true, delayMinMs: 1000, delayMaxMs: 5000, batchSize: 10, maxPerHour: 100, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", body: "Corpo", updatedAt: null };

describe("notificacoesWhatsappService", () => {
  it("GET status e GET/PUT config (sem assunto)", async () => {
    api.mockResolvedValue({ configured: true });
    expect(await svc.getStatus()).toEqual({ configured: true });
    expect(api).toHaveBeenLastCalledWith(`${B}/status`, undefined);
    api.mockResolvedValue(CONFIG);
    await svc.getConfig();
    const { updatedAt, ...input } = CONFIG; void updatedAt;
    await svc.updateConfig(input);
    expect(api).toHaveBeenLastCalledWith(`${B}/config`, { method: "PUT", body: JSON.stringify(input) });
  });

  it("destinatários, CSV, teste, histórico e reenvio nos endpoints certos", async () => {
    api.mockResolvedValue({ items: [{ id: 1, telefone: "5582999998888", nome: null, source: "MANUAL", optOut: false }], page: 1, pageSize: 20, total: 1 });
    expect((await svc.listRecipients(1, 20)).items[0].telefone).toBe("5582999998888");
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios?page=1&pageSize=20`, undefined);
    api.mockResolvedValue({ accepted: 2, duplicates: 0, rejected: 0 });
    await svc.addRecipients([{ telefone: "82999998888" }, { telefone: "82988887777", nome: "Ana" }]);
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios`, { method: "POST", body: JSON.stringify({ telefones: ["82999998888", { telefone: "82988887777", nome: "Ana" }] }) });
    api.mockResolvedValue({ modo: "previa", accepted: 0, duplicates: { lines: [], alreadyRegistered: 0 }, rejected: [{ line: 2, reason: "INVALID_PHONE" }], totalLines: 2, gravado: false });
    expect((await svc.importCsv("x", "previa")).rejected[0].reason).toBe("INVALID_PHONE");
    api.mockResolvedValue({ sent: true });
    await svc.sendTest("82999998888");
    expect(api).toHaveBeenLastCalledWith(`${B}/teste`, { method: "POST", body: JSON.stringify({ telefone: "82999998888" }) });
    api.mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
    await svc.listHistory(1, 20, "FAILED");
    expect(api).toHaveBeenLastCalledWith(`${B}/historico?page=1&pageSize=20&status=FAILED`, undefined);
    api.mockResolvedValue({ id: 9, status: "PENDING" });
    await svc.resend(9);
    expect(api).toHaveBeenLastCalledWith(`${B}/historico/9/reenviar`, { method: "POST" });
  });

  it("rejeita resposta fora do contrato", async () => {
    api.mockResolvedValue({ configured: "sim" });
    await expect(svc.getStatus()).rejects.toThrow(/formato esperado/);
  });

  it("convocação automática: GET e PUT em /convocacao-automatica", async () => {
    const estado = {
      enabled: false, dddPrioritario: "79", agendaId: 3, tipoAlvo: "EXATO", priorizarFrequencia: true, priorizarRecencia: true, maxDestinatarios: 500, cooldownDias: null, agenda: { id: 3, name: "Doação Centro", slug: "doacao-centro", status: "ACTIVE" },
      bloqueio: null, agendasElegiveis: [{ id: 3, name: "Doação Centro" }], updatedAt: null, whatsappConfigured: true,
    };
    api.mockResolvedValue(estado);
    expect(await svc.getConvocacaoAuto()).toEqual(estado);
    expect(api).toHaveBeenLastCalledWith(`${B}/convocacao-automatica`, undefined);
    const entrada = { enabled: true, dddPrioritario: "", agendaId: 3, tipoAlvo: "COMPATIVEIS" as const, priorizarFrequencia: false, priorizarRecencia: true, maxDestinatarios: 80, cooldownDias: 14 };
    await svc.updateConvocacaoAuto(entrada);
    expect(api).toHaveBeenLastCalledWith(`${B}/convocacao-automatica`, { method: "PUT", body: JSON.stringify(entrada) });
  });

  it("convocação automática: back sem os parâmetros da fila usa os padrões (EXATO, fila por frequência e recência, teto 500, cooldown do servidor)", async () => {
    api.mockResolvedValue({ enabled: false, dddPrioritario: "79", agendaId: null, agenda: null, bloqueio: null, agendasElegiveis: [], updatedAt: null, whatsappConfigured: true });
    expect(await svc.getConvocacaoAuto()).toMatchObject({ tipoAlvo: "EXATO", priorizarFrequencia: true, priorizarRecencia: true, maxDestinatarios: 500, cooldownDias: null });
  });

  it("convocação automática: bloqueio fora do contrato é rejeitado", async () => {
    api.mockResolvedValue({
      enabled: true, dddPrioritario: "79", agendaId: null, agenda: null, bloqueio: "OUTRO", agendasElegiveis: [], updatedAt: null, whatsappConfigured: true,
    });
    await expect(svc.getConvocacaoAuto()).rejects.toThrow(/formato esperado/);
  });
});
