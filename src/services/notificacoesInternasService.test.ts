import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiClient", async (orig) => ({ ...(await orig<typeof import("@/lib/apiClient")>()), apiClient: vi.fn() }));

import { apiClient, ApiError } from "@/lib/apiClient";
import { notificacoesInternasService as svc } from "./notificacoesInternasService";

const B = "/api/admin/captacao/notificacoes-internas";
const api = vi.mocked(apiClient);
beforeEach(() => api.mockReset());

const CONFIG = { enabled: true, delayMinMs: 1000, delayMaxMs: 5000, batchSize: 10, maxPerHour: 100, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", subject: "Assunto", body: "Corpo", updatedAt: null };

describe("notificacoesInternasService", () => {
  it("GET/PUT config", async () => {
    api.mockResolvedValue(CONFIG);
    await svc.getConfig();
    expect(api).toHaveBeenLastCalledWith(`${B}/config`, undefined);
    const { updatedAt, ...input } = CONFIG; void updatedAt;
    await svc.updateConfig(input);
    expect(api).toHaveBeenLastCalledWith(`${B}/config`, { method: "PUT", body: JSON.stringify(input) });
  });

  it("lista destinatários com paginação e opera nos endpoints certos", async () => {
    api.mockResolvedValue({ items: [], page: 2, pageSize: 20, total: 0 });
    await svc.listRecipients(2, 20);
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios?page=2&pageSize=20`, undefined);
    api.mockResolvedValue({ accepted: 1, duplicates: 0, rejected: 0 });
    await svc.addRecipients([{ email: "a@b.com" }, { email: "c@d.com", nome: "Ana Souza" }]);
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios`, { method: "POST", body: JSON.stringify({ emails: ["a@b.com", { email: "c@d.com", nome: "Ana Souza" }] }) });
    await svc.importUsers(true);
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios/importar-usuarios`, { method: "POST", body: JSON.stringify({ somenteAdmins: true }) });
    api.mockResolvedValue({ id: 3, optOut: true, nome: null });
    await svc.updateRecipient(3, { optOut: true });
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios/3`, { method: "PATCH", body: JSON.stringify({ optOut: true }) });
    await svc.updateRecipient(3, { nome: "Ana" });
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios/3`, { method: "PATCH", body: JSON.stringify({ nome: "Ana" }) });
    api.mockResolvedValue({ success: true });
    await svc.removeRecipient(3);
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios/3`, { method: "DELETE" });
  });

  it("importa CSV (prévia/confirmar), teste, histórico e reenvio", async () => {
    api.mockResolvedValue({ modo: "previa", accepted: 1, duplicates: { lines: [], alreadyRegistered: 0 }, rejected: [], totalLines: 1, gravado: false });
    await svc.importCsv("a@b.com", "previa");
    expect(api).toHaveBeenLastCalledWith(`${B}/destinatarios/importar-csv`, { method: "POST", body: JSON.stringify({ csv: "a@b.com", modo: "previa" }) });
    api.mockResolvedValue({ sent: true });
    await svc.sendTest("a@b.com");
    expect(api).toHaveBeenLastCalledWith(`${B}/teste`, { method: "POST", body: JSON.stringify({ email: "a@b.com" }) });
    api.mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
    await svc.listHistory(1, 20, "FAILED");
    expect(api).toHaveBeenLastCalledWith(`${B}/historico?page=1&pageSize=20&status=FAILED`, undefined);
    api.mockResolvedValue({ id: 9, status: "PENDING" });
    await svc.resend(9);
    expect(api).toHaveBeenLastCalledWith(`${B}/historico/9/reenviar`, { method: "POST" });
  });

  it("propaga ApiError e rejeita resposta fora do contrato", async () => {
    api.mockRejectedValue(new ApiError("sem smtp", 503, "MAILER_DISABLED"));
    await expect(svc.sendTest("a@b.com")).rejects.toMatchObject({ status: 503, code: "MAILER_DISABLED" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    api.mockResolvedValue({ foo: 1 });
    await expect(svc.getConfig()).rejects.toThrow(/formato esperado/);
  });
});
