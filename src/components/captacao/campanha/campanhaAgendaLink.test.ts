import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { makeAgenda } from "../testFixtures";
import { agendaLinkError, eligibleAgendas, linkErrorNeedsReload, linkNeedsWarning } from "./campanhaAgendaLink";

const campanha = { unitId: 1, serviceId: 10, timezone: "America/Sao_Paulo", effectiveStatus: "ACTIVE" as const };

describe("campanhaAgendaLink", () => {
  it("eligibleAgendas: sem campanha (null/ausente), mesma unidade, serviço e fuso", () => {
    const rows = [
      makeAgenda({ id: 1, campanhaId: null }),
      makeAgenda({ id: 2, campanhaId: undefined }),
      makeAgenda({ id: 3, campanhaId: 5 }),
      makeAgenda({ id: 4, unitId: 2 }),
      makeAgenda({ id: 5, serviceId: 11 }),
      makeAgenda({ id: 6, timezone: "America/Manaus" }),
    ];
    expect(eligibleAgendas(rows, campanha).map((a) => a.id)).toEqual([1, 2]);
  });

  it("linkNeedsWarning: agenda ACTIVE ou campanha fora do ar", () => {
    expect(linkNeedsWarning({ status: "DRAFT" }, { effectiveStatus: "ACTIVE" })).toBe(false);
    expect(linkNeedsWarning({ status: "ACTIVE" }, { effectiveStatus: "ACTIVE" })).toBe(true);
    expect(linkNeedsWarning({ status: "DRAFT" }, { effectiveStatus: "PAUSED" })).toBe(true);
  });

  it("agendaLinkError traduz os códigos de domínio e cai na mensagem do servidor", () => {
    expect(agendaLinkError(new ApiError("x", 409, "AGENDA_ALREADY_LINKED"))).toMatch(/outra campanha/);
    expect(agendaLinkError(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD", undefined, undefined, { appointmentsOutside: 2 }))).toMatch(/^2 agendamento\(s\)/);
    expect(agendaLinkError(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD"))).toMatch(/^Há agendamentos/);
    expect(agendaLinkError(new ApiError("x", 409, "CAMPAIGN_CLOSED"))).toMatch(/encerrada ou cancelada/);
    expect(agendaLinkError(new ApiError("x", 404, "AGENDA_NOT_FOUND"))).toMatch(/não existe mais/);
    expect(agendaLinkError(new ApiError("x", 400, "VALIDATION_ERROR", { timezone: "Deve ser o fuso da campanha" }))).toMatch(/mesma unidade, serviço e fuso.*fuso da campanha/);
    expect(agendaLinkError(new ApiError("Falhou", 500, "X"))).toBe("Falhou");
    expect(agendaLinkError(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR"))).toBe("Dados inválidos");
    expect(agendaLinkError("boom")).toBe("Não foi possível concluir a operação.");
  });

  it("linkErrorNeedsReload só para erros de estado desatualizado", () => {
    expect(linkErrorNeedsReload(new ApiError("x", 409, "AGENDA_ALREADY_LINKED"))).toBe(true);
    expect(linkErrorNeedsReload(new ApiError("x", 404, "AGENDA_NOT_FOUND"))).toBe(true);
    expect(linkErrorNeedsReload(new ApiError("x", 500))).toBe(false);
    expect(linkErrorNeedsReload(new Error("x"))).toBe(false);
  });

  it("linkNeedsWarning: campanha DRAFT/ENDED/CANCELLED sempre avisa; agenda ACTIVE avisa em qualquer campanha", () => {
    for (const effectiveStatus of ["DRAFT", "ENDED", "CANCELLED"] as const) {
      expect(linkNeedsWarning({ status: "DRAFT" }, { effectiveStatus })).toBe(true);
      expect(linkNeedsWarning({ status: "ACTIVE" }, { effectiveStatus })).toBe(true);
    }
    expect(linkNeedsWarning({ status: "INACTIVE" }, { effectiveStatus: "ACTIVE" })).toBe(false);
  });

  it("linkErrorNeedsReload: todos os códigos de estado desatualizado recarregam; validação e erro sem código não", () => {
    for (const code of ["AGENDA_ALREADY_LINKED", "AGENDA_NOT_FOUND", "CAMPAIGN_CLOSED", "APPOINTMENTS_OUTSIDE_PERIOD"]) {
      expect(linkErrorNeedsReload(new ApiError("x", 409, code))).toBe(true);
    }
    expect(linkErrorNeedsReload(new ApiError("x", 400, "VALIDATION_ERROR"))).toBe(false);
    expect(linkErrorNeedsReload(new ApiError("x", 409))).toBe(false);
  });

  it("agendaLinkError: contagem 0 e não numérica; VALIDATION_ERROR com fields vazio cai na mensagem do servidor", () => {
    expect(agendaLinkError(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD", undefined, undefined, { appointmentsOutside: 0 }))).toMatch(/^0 agendamento\(s\)/);
    expect(agendaLinkError(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD", undefined, undefined, { appointmentsOutside: "3" }))).toMatch(/^Há agendamentos/);
    expect(agendaLinkError(new ApiError("Inválido", 400, "VALIDATION_ERROR", {}))).toBe("Inválido");
  });

  it("eligibleAgendas: lista vazia e não muta a entrada", () => {
    const rows = [makeAgenda({ id: 1, campanhaId: 2 })];
    expect(eligibleAgendas([], campanha)).toEqual([]);
    expect(eligibleAgendas(rows, campanha)).toEqual([]);
    expect(rows).toHaveLength(1);
  });
});
