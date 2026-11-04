import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { captacaoService } from "./captacaoService";

afterEach(() => vi.clearAllMocks());

const agenda = {
  id: 7, slug: "a", name: "A", description: null, unitId: 1, serviceId: 2, status: "ACTIVE", timezone: "America/Sao_Paulo",
  slotIntervalMinutes: 15, slotCapacity: 1, dailyCapacity: null, minAdvanceMinutes: 0, maxAdvanceDays: 30, instructions: null,
  requiredFields: {}, privacyNotice: null, consentVersion: "1", publishedQuestionnaireId: null,
};

describe("captacaoService", () => {
  it("monta as URLs do admin com query só dos filtros preenchidos", async () => {
    vi.mocked(apiClient).mockResolvedValue([agenda]);
    await captacaoService.listAgendas({ unitId: 3 });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas?unitId=3", undefined);
    await captacaoService.listAgendas();
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas", undefined);

    vi.mocked(apiClient).mockResolvedValue({ items: [], total: 0, page: 2, limit: 20 });
    await captacaoService.listAppointments(7, { status: "FALTOU", page: 2, from: "" });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas/7/agendamentos?status=FALTOU&page=2", undefined);
  });

  it("envia corpo JSON e método corretos nas mutações", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ...agenda, regras: [] });
    await captacaoService.replaceRegras(7, []);
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas/7/regras", { method: "PUT", body: JSON.stringify({ regras: [] }) });

    vi.mocked(apiClient).mockResolvedValue({ id: 5, status: "COMPARECEU" });
    await captacaoService.setAttendance(5, "COMPARECEU");
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos/5/status", { method: "PATCH", body: JSON.stringify({ status: "COMPARECEU" }) });

    vi.mocked(apiClient).mockResolvedValue({ id: 9, status: "PENDING" });
    await captacaoService.resendEmail(9);
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/emails/9/reenviar", { method: "POST" });

    vi.mocked(apiClient).mockResolvedValue({ id: 5, anonymized: true, alreadyAnonymized: false });
    await captacaoService.anonymizeAppointment(5);
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos/5", { method: "DELETE" });
  });

  it("busca por titular manda CPF/e-mail no corpo do POST, nunca na URL", async () => {
    const row = {
      id: 5, agendaId: 7, slotStart: "2026-11-03T11:00:00.000Z", slotDate: "2026-11-03", status: "PENDENTE_CONFIRMACAO",
      donorName: "Maria", donorEmail: "maria@example.com", donorPhone: null, donorCpf: "***.982.247-**", createdAt: "2026-11-01T12:00:00.000Z",
      confirmExpiresAt: "2026-11-01T12:30:00.000Z", confirmedAt: null, cancelledAt: null, anonymized: false, agenda: { slug: "a", name: "A" },
    };
    vi.mocked(apiClient).mockResolvedValue({ items: [row], limit: 100 });
    const res = await captacaoService.searchByPerson({ cpf: "52998224725" });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos/busca", { method: "POST", body: JSON.stringify({ cpf: "52998224725" }) });
    expect(res.items[0]).toMatchObject({ status: "PENDENTE_CONFIRMACAO", agenda: { name: "A" } });

    await captacaoService.searchByPerson({ email: "maria@example.com" });
    const [url, init] = vi.mocked(apiClient).mock.calls.at(-1)!;
    expect(url).not.toContain("maria");
    expect(init).toEqual({ method: "POST", body: JSON.stringify({ email: "maria@example.com" }) });
  });

  it("cancelamento em lote da mesma rede", async () => {
    vi.mocked(apiClient).mockResolvedValue({ cancelled: 2, ids: [5, 6] });
    await expect(captacaoService.cancelSameIp(5)).resolves.toEqual({ cancelled: 2, ids: [5, 6] });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos/5/cancelar-mesmo-ip", { method: "POST" });
  });

  it("aceita os campos novos da agenda e tolera back sem eles (defaults)", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ...agenda, minAge: 16, maxAge: 69, acceptsMinors: true, healthConsentText: "S", guardianConsentText: "R" });
    await expect(captacaoService.getAgenda(7)).resolves.toMatchObject({ minAge: 16, maxAge: 69, acceptsMinors: true, healthConsentText: "S", guardianConsentText: "R" });
    vi.mocked(apiClient).mockResolvedValue(agenda);
    await expect(captacaoService.getAgenda(7)).resolves.toMatchObject({ minAge: null, maxAge: null, acceptsMinors: false, healthConsentText: null });
  });

  it("detalhe com consentimentos, sha e sameIpActive", async () => {
    vi.mocked(apiClient).mockResolvedValue({
      id: 5, agendaId: 7, slotStart: "2026-11-03T11:00:00.000Z", slotDate: "2026-11-03", status: "EXPIRADO", donorName: null, donorEmail: null,
      donorPhone: null, donorCpf: null, donorBirthDate: null, consentVersion: "2", consentNoticeSha256: "a", consentAt: "2026-11-01T12:00:00.000Z",
      healthConsentAt: "2026-11-01T12:00:00.000Z", healthConsentSha256: "b", guardianConsentAt: null, guardianConsentSha256: null,
      createdAt: "2026-11-01T12:00:00.000Z", confirmExpiresAt: "2026-11-01T12:30:00.000Z", confirmedAt: null, cancelledAt: null, anonymized: true,
      questionarioVersion: null, sameIpActive: 2, respostas: [],
      emails: [{ id: 1, kind: "CONFIRMATION_REQUEST", status: "SENT", attempts: 1, lastError: null, nextAttemptAt: null, sentAt: null, createdAt: "2026-11-01T12:00:00.000Z" }],
    });
    await expect(captacaoService.getAppointment(5)).resolves.toMatchObject({ status: "EXPIRADO", healthConsentSha256: "b", sameIpActive: 2 });
  });

  it("resposta fora do contrato vira erro explícito", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(apiClient).mockResolvedValue({ id: "x" });
    await expect(captacaoService.getAgenda(7)).rejects.toThrow(/formato esperado/);
  });

  it("Agendados do dia: GET sem busca na URL e POST com q no corpo", async () => {
    const item = {
      id: 1, agendaId: 7, slotStart: "2026-11-03T12:00:00Z", slotDate: "2026-11-03", status: "AGENDADO", donorName: "Ana",
      donorCpf: null, createdAt: "2026-11-01T10:00:00Z", cancelledAt: null, anonymized: false, agendaName: "A", agendaTimezone: "America/Sao_Paulo", unitId: 1, serviceId: 2,
    };
    // Mesmo que o servidor mande e-mail/telefone, o DTO do dia os descarta (atendimento não os vê).
    vi.mocked(apiClient).mockResolvedValue({ items: [{ ...item, donorEmail: "a@b.com", donorPhone: "11999999999" }], total: 1, page: 1, limit: 20 });
    const day = await captacaoService.listDayAppointments({ date: "2026-11-03", unitId: 1, page: 1 });
    expect(day.items[0]).not.toHaveProperty("donorEmail");
    expect(day.items[0]).not.toHaveProperty("donorPhone");
    expect(day.items[0].agendaTimezone).toBe("America/Sao_Paulo");
    await expect(captacaoService.listDayAppointments({ date: "2026-11-03", unitId: 1, page: 1 })).resolves.toMatchObject({ total: 1 });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos?date=2026-11-03&unitId=1&page=1", undefined);
    await captacaoService.searchDayAppointments("52998224725", { date: "2026-11-03" });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendamentos/dia/busca", {
      method: "POST", body: JSON.stringify({ date: "2026-11-03", q: "52998224725" }),
    });
  });
});
