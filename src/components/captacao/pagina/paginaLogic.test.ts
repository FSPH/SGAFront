import { describe, it, expect } from "vitest";
import { openAgendasByService, sameInput, tabOfError, toInput, validatePage } from "./paginaLogic";
import type { BookingPageDto } from "@/shared/captacaoPagina";

const dto: BookingPageDto = {
  published: true, title: "Agende", subtitle: "x", headerName: "", logoUrl: null, servicesMode: "all", serviceIds: [], allowSaveData: true, allowRecover: true, allowCancel: true,
  emptyMessage: "", receiptMessage: "", embedDomains: [], embedEvents: true, updatedAt: "2026-12-04T00:00:00Z", confirmTtlMinutes: 30,
};

describe("paginaLogic", () => {
  it("toInput tira os campos de leitura", () => {
    const i = toInput(dto);
    expect(i).not.toHaveProperty("updatedAt");
    expect(i).not.toHaveProperty("confirmTtlMinutes");
    expect(i.title).toBe("Agende");
  });
  it("validação e aba do erro", () => {
    expect(validatePage(toInput(dto))).toEqual({});
    expect(validatePage({ ...toInput(dto), title: "ab" })).toHaveProperty("title");
    expect(validatePage({ ...toInput(dto), servicesMode: "selected", serviceIds: [] })).toHaveProperty("serviceIds");
    expect(validatePage({ ...toInput(dto), logoUrl: "javascript:x" })).toHaveProperty("logoUrl");
    expect(validatePage({ ...toInput(dto), emptyMessage: "x".repeat(201) })).toHaveProperty("emptyMessage");
    expect(tabOfError({ title: "x" })).toBe("aparencia");
    expect(tabOfError({ serviceIds: "x" })).toBe("servicos");
    expect(tabOfError({ receiptMessage: "x" })).toBe("textos");
    expect(tabOfError({})).toBeNull();
  });
  it("agendas abertas por serviço e igualdade", () => {
    expect(openAgendasByService([{ serviceId: 1, status: "ACTIVE" }, { serviceId: 1, status: "ACTIVE" }, { serviceId: 1, status: "DRAFT" }, { serviceId: 2, status: "INACTIVE" }])).toEqual({ 1: 2 });
    expect(sameInput(toInput(dto), toInput(dto))).toBe(true);
    expect(sameInput(toInput(dto), { ...toInput(dto), published: false })).toBe(false);
  });
});
