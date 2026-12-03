import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { captacaoService, AttendanceSchema } from "./captacaoService";
import { makeCampanha, makeListItem } from "@/components/captacao/campanha/testFixtures";

afterEach(() => vi.clearAllMocks());

const agenda = {
  id: 7, slug: "a", name: "A", description: null, unitId: 1, serviceId: 2, status: "ACTIVE", timezone: "America/Sao_Paulo",
  slotCapacity: 1, dailyCapacity: null, minAdvanceMinutes: 0, maxAdvanceDays: 30, instructions: null,
  requiredFields: {}, publishedQuestionnaireId: null,
  confirmRequestSubject: null, confirmRequestBody: null, confirmedSubject: "Confirmado - {agenda}", confirmedBody: null,
};

const consentConfig = {
  consentVersion: "G-3", privacyNotice: "x".repeat(200), healthConsentText: "Saúde", guardianConsentText: "Responsável",
  updatedAt: "2026-11-01T12:00:00.000Z", updatedBy: { id: 7, name: "Maria" },
  impact: { activeAgendas: 2, activeWithQuestionnaire: 1, activeAcceptingMinors: 0 }, limits: { privacyNoticeMin: 200, textMax: 20000 },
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

  it("aceita os campos de idade da agenda e tolera back sem eles (defaults); a agenda não traz mais intervalo nem consentimento", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ...agenda, minAge: 16, maxAge: 69, acceptsMinors: true });
    await expect(captacaoService.getAgenda(7)).resolves.toMatchObject({ minAge: 16, maxAge: 69, acceptsMinors: true, confirmedSubject: "Confirmado - {agenda}", confirmedBody: null });
    vi.mocked(apiClient).mockResolvedValue(agenda);
    const parsed = await captacaoService.getAgenda(7);
    expect(parsed).toMatchObject({ minAge: null, maxAge: null, acceptsMinors: false });
    expect(parsed).not.toHaveProperty("slotIntervalMinutes");
    expect(parsed).not.toHaveProperty("privacyNotice");
  });

  it("replaceRegras envia uma regra por dia, cada uma com o seu intervalo", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ...agenda, regras: [{ kind: "WEEKLY", weekday: 1, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 20 }] });
    const regras = [1, 2].map((weekday) => ({ kind: "WEEKLY" as const, weekday, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 20, slotCapacity: null, dailyCapacity: null }));
    const saved = await captacaoService.replaceRegras(7, regras);
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas/7/regras", { method: "PUT", body: JSON.stringify({ regras }) });
    expect(saved.regras?.[0].slotIntervalMinutes).toBe(20);
  });

  it("consentimento global: GET e PUT em /consent-config, com ifVersion e sem versão nova", async () => {
    vi.mocked(apiClient).mockResolvedValue(consentConfig);
    await expect(captacaoService.getConsentConfig()).resolves.toMatchObject({ consentVersion: "G-3", impact: { activeAgendas: 2 }, updatedBy: { name: "Maria" } });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/consent-config", undefined);

    const input = { privacyNotice: "novo", healthConsentText: null, guardianConsentText: null, ifVersion: "G-3" };
    vi.mocked(apiClient).mockResolvedValue({ ...consentConfig, consentVersion: "G-4" });
    await expect(captacaoService.updateConsentConfig(input)).resolves.toMatchObject({ consentVersion: "G-4" });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/consent-config", { method: "PUT", body: JSON.stringify(input) });
    expect(JSON.parse(vi.mocked(apiClient).mock.calls.at(-1)![1]!.body as string)).not.toHaveProperty("consentVersion");
  });

  it("updateConsentConfig envia approvalRef quando informado", async () => {
    const input = { privacyNotice: "novo", healthConsentText: null, guardianConsentText: null, ifVersion: "G-3", approvalRef: "JUR-1" };
    vi.mocked(apiClient).mockResolvedValue(consentConfig);
    await captacaoService.updateConsentConfig(input);
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/consent-config", { method: "PUT", body: JSON.stringify(input) });
  });

  it("consent-config fora do contrato vira erro explícito", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(apiClient).mockResolvedValue({ consentVersion: 3 });
    await expect(captacaoService.getConsentConfig()).rejects.toThrow(/formato esperado/);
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

  it("AttendanceSchema aceita senha opcional no check-in e rejeita senha malformada", () => {
    expect(AttendanceSchema.parse({ id: 5, status: "FALTOU" })).toEqual({ id: 5, status: "FALTOU" });
    const ticket = { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação" };
    expect(AttendanceSchema.parse({ id: 5, status: "COMPARECEU", ticket }).ticket).toEqual(ticket);
    expect(AttendanceSchema.parse({ id: 5, status: "COMPARECEU", ticket: { ...ticket, priorityType: null } }).ticket?.priorityType).toBeNull();
    expect(AttendanceSchema.safeParse({ id: 5, status: "COMPARECEU", ticket: { id: 1 } }).success).toBe(false);
  });

  it("setAttendance devolve a senha emitida", async () => {
    const ticket = { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação" };
    vi.mocked(apiClient).mockResolvedValue({ id: 5, status: "COMPARECEU", ticket });
    expect((await captacaoService.setAttendance(5, "COMPARECEU")).ticket).toEqual(ticket);
  });
});

describe("captacaoService: campanhas", () => {
  const detail = {
    ...makeCampanha(),
  };
  const BASE = "/api/admin/captacao/campanhas";

  it("lista monta a query só com os filtros preenchidos e valida a resposta", async () => {
    vi.mocked(apiClient).mockResolvedValue({ items: [makeListItem()], total: 1, page: 2, limit: 12 });
    const r = await captacaoService.listCampanhas({ status: "ACTIVE", unitId: 1, q: "mutirão", page: 2, limit: 12, serviceId: undefined });
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}?status=ACTIVE&unitId=1&q=mutir%C3%A3o&page=2&limit=12`, undefined);
    expect(r.total).toBe(1);
    await captacaoService.listCampanhas();
    expect(apiClient).toHaveBeenLastCalledWith(BASE, undefined);
  });

  it("detalhe, criação, atualização parcial, status e exclusão usam rota e método certos", async () => {
    vi.mocked(apiClient).mockResolvedValue(detail);
    await captacaoService.getCampanha(3);
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3`, undefined);

    await captacaoService.createCampanha({ name: "x" } as never);
    expect(apiClient).toHaveBeenLastCalledWith(BASE, { method: "POST", body: JSON.stringify({ name: "x" }) });

    await captacaoService.updateCampanha(3, { publicText: null });
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3`, { method: "PUT", body: JSON.stringify({ publicText: null }) });

    await captacaoService.setCampanhaStatus(3, "PAUSED");
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3/status`, { method: "PATCH", body: JSON.stringify({ status: "PAUSED" }) });

    vi.mocked(apiClient).mockResolvedValue({ success: true });
    await captacaoService.deleteCampanha(3);
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3`, { method: "DELETE" });
  });

  it("gerar agenda envia o corpo da agenda para a rota da campanha e devolve a agenda vinculada", async () => {
    vi.mocked(apiClient).mockResolvedValue({ campaignId: 3, agenda: { ...agenda, status: "DRAFT", campanhaId: 3 } });
    const r = await captacaoService.createCampanhaAgenda(3, { name: "A", status: "DRAFT" } as never);
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3/agenda`, { method: "POST", body: JSON.stringify({ name: "A", status: "DRAFT" }) });
    expect(r.agenda.campanhaId).toBe(3);
  });

  it("vincular/desvincular agenda: PUT/DELETE sem corpo em /campanhas/:id/agendas/:agendaId e parse do contrato", async () => {
    vi.mocked(apiClient).mockResolvedValue({ campaignId: 3, agenda: { ...agenda, campanhaId: 3 } });
    expect((await captacaoService.linkCampanhaAgenda(3, 7)).agenda.campanhaId).toBe(3);
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3/agendas/7`, { method: "PUT" });
    vi.mocked(apiClient).mockResolvedValue({ campaignId: 3, agenda: { ...agenda, campanhaId: null } });
    expect((await captacaoService.unlinkCampanhaAgenda(3, 7)).agenda.campanhaId).toBeNull();
    expect(apiClient).toHaveBeenLastCalledWith(`${BASE}/3/agendas/7`, { method: "DELETE" });
  });

  it("vincular/desvincular: propaga o erro de domínio sem engolir (código e corpo preservados)", async () => {
    const err = Object.assign(new Error("x"), { status: 409, code: "APPOINTMENTS_OUTSIDE_PERIOD", body: { appointmentsOutside: 2 } });
    vi.mocked(apiClient).mockRejectedValue(err);
    await expect(captacaoService.linkCampanhaAgenda(3, 7)).rejects.toBe(err);
    await expect(captacaoService.unlinkCampanhaAgenda(3, 7)).rejects.toBe(err);
  });

  it("vincular: resposta sem agenda é rejeitada pelo contrato", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(apiClient).mockResolvedValue({ campaignId: 3 });
    await expect(captacaoService.linkCampanhaAgenda(3, 7)).rejects.toThrow("não corresponde ao formato esperado");
    spy.mockRestore();
  });

  it("listAgendas aceita serviceId e semCampanha (só envia semCampanha quando true)", async () => {
    vi.mocked(apiClient).mockResolvedValue([agenda]);
    await captacaoService.listAgendas({ unitId: 1, serviceId: 2, semCampanha: true });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas?unitId=1&serviceId=2&semCampanha=true", undefined);
    await captacaoService.listAgendas({ semCampanha: false });
    expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/agendas", undefined);
  });

  it("resposta fora do contrato vira erro explícito (sem vazar dados)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(apiClient).mockResolvedValue({ ...detail, effectiveStatus: "???" });
    await expect(captacaoService.getCampanha(3)).rejects.toThrow("não corresponde ao formato esperado");
    spy.mockRestore();
  });
  describe("tipos de ação", () => {
    const tipo = { id: 4, nome: "Mutirão", descricao: null, ativo: true, campaignCount: 2, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" };

    it("lista, cria, edita (PATCH) e exclui nas rotas /tipos-acao", async () => {
      vi.mocked(apiClient).mockResolvedValue({ items: [tipo], total: 1 });
      expect((await captacaoService.listActionTypes()).items[0].nome).toBe("Mutirão");
      expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/tipos-acao", undefined);

      vi.mocked(apiClient).mockResolvedValue(tipo);
      await captacaoService.createActionType({ nome: "Mutirão", descricao: "x" });
      expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/tipos-acao", { method: "POST", body: JSON.stringify({ nome: "Mutirão", descricao: "x" }) });
      await captacaoService.updateActionType(4, { ativo: false });
      expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/tipos-acao/4", { method: "PATCH", body: JSON.stringify({ ativo: false }) });

      vi.mocked(apiClient).mockResolvedValue({ success: true });
      await captacaoService.deleteActionType(4);
      expect(apiClient).toHaveBeenLastCalledWith("/api/admin/captacao/tipos-acao/4", { method: "DELETE" });
    });

    it("propaga os 409 (ACTION_TYPE_CONFLICT e TYPE_IN_USE) com código e corpo intactos; resposta fora do contrato é recusada", async () => {
      const conflict = Object.assign(new Error("x"), { status: 409, code: "ACTION_TYPE_CONFLICT", body: { existing: tipo } });
      vi.mocked(apiClient).mockRejectedValue(conflict);
      await expect(captacaoService.createActionType({ nome: "Mutirão" })).rejects.toBe(conflict);
      const inUse = Object.assign(new Error("x"), { status: 409, code: "TYPE_IN_USE", body: { campaignCount: 2 } });
      vi.mocked(apiClient).mockRejectedValue(inUse);
      await expect(captacaoService.deleteActionType(4)).rejects.toBe(inUse);

      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(apiClient).mockResolvedValue({ items: [{ id: 1 }], total: 1 });
      await expect(captacaoService.listActionTypes()).rejects.toThrow("não corresponde ao formato esperado");
      spy.mockRestore();
    });
  });
});
