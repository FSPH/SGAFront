import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { CSV_REASON_TEXT, notifErrorMessage, toDraft, validateDraft } from "./notificacoesLogic";

const base = toDraft({ enabled: true, delayMinMs: 1000, delayMaxMs: 2000, batchSize: 5, maxPerHour: 50, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", subject: "", body: "Estoque {{tipoSanguineo}}", updatedAt: null });

describe("validateDraft por canal", () => {
  it("WhatsApp: sem assunto e com limites próprios", () => {
    expect(validateDraft(base, "whatsapp")).toEqual({});
    expect(validateDraft({ ...base, batchSize: "101" }, "whatsapp").batchSize).toBe("Máximo 100.");
    expect(validateDraft({ ...base, maxPerHour: "2001" }, "whatsapp").maxPerHour).toBe("Máximo 2000.");
    expect(validateDraft({ ...base, body: "a".repeat(1001) }, "whatsapp").body).toBe("Máximo 1000 caracteres.");
    expect(validateDraft({ ...base, body: "ab" }, "whatsapp").body).toBe("Mínimo 3 caracteres.");
  });
  it("E-mail continua exigindo assunto e aceitando lote de 200", () => {
    expect(validateDraft(base).subject).toBe("Mínimo 3 caracteres.");
    expect(validateDraft({ ...base, subject: "Alerta", batchSize: "200", body: "a".repeat(1001) })).toEqual({});
  });
});

describe("notifErrorMessage no WhatsApp", () => {
  it("503 WHATSAPP_DISABLED e 503 genérico", () => {
    expect(notifErrorMessage(new ApiError("x", 503, "WHATSAPP_DISABLED"), "f", "whatsapp")).toBe("A Evolution API não está configurada no servidor.");
    expect(notifErrorMessage(new ApiError("x", 503), "f", "whatsapp")).toBe("A Evolution API não está configurada no servidor.");
  });
  it("502 SEND_FAILED traz o motivo; 502 sem código é genérico; 429 é limite", () => {
    const e = new ApiError("x", 502, "SEND_FAILED", undefined, undefined, { reason: "instance closed" });
    expect(notifErrorMessage(e, "f", "whatsapp")).toMatch(/A Evolution recusou o envio \(instance closed\)/);
    expect(notifErrorMessage(new ApiError("x", 502), "f", "whatsapp")).toBe("Falha ao enviar pela Evolution API.");
    expect(notifErrorMessage(new ApiError("x", 429), "f", "whatsapp")).toMatch(/Muitas tentativas/);
  });
  it("o e-mail mantém as mensagens de SMTP", () => {
    expect(notifErrorMessage(new ApiError("x", 503, "MAILER_DISABLED"))).toMatch(/SMTP/);
  });
  it("motivo de rejeição de telefone", () => expect(CSV_REASON_TEXT.INVALID_PHONE).toBe("Telefone inválido"));
});
