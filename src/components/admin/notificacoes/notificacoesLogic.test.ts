import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import {
  insertAtCursor, mapApiFields, msToSeconds, notifErrorMessage, parseEmailList, renderPreview, secondsToMs, toDraft, toInput,
  unknownVariables, validateDraft,
} from "./notificacoesLogic";

const CONFIG = { enabled: true, delayMinMs: 1500, delayMaxMs: 5000, batchSize: 10, maxPerHour: 100, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", subject: "Estoque {{tipoSanguineo}}", body: "Qtd {{quantidade}}", updatedAt: null };

describe("conversão e formulário", () => {
  it("converte segundos <-> ms", () => {
    expect(msToSeconds(1500)).toBe(1.5);
    expect(secondsToMs(1.5)).toBe(1500);
    expect(secondsToMs(0.1 + 0.2)).toBe(300);
  });

  it("ida e volta do rascunho preserva os valores em ms", () => {
    const { updatedAt, ...input } = CONFIG; void updatedAt;
    expect(toInput(toDraft(CONFIG))).toEqual(input);
  });

  it("valida limites e mensagens", () => {
    const base = toDraft(CONFIG);
    expect(validateDraft(base)).toEqual({});
    const e = validateDraft({ ...base, delayMaxS: "601", batchSize: "0", maxPerHour: "5001", subject: "ab", body: "", windowStart: "8h" });
    expect(e.delayMaxS).toMatch(/Máximo 600/);
    expect(e.batchSize).toMatch(/Mínimo 1/);
    expect(e.maxPerHour).toMatch(/Máximo 5000/);
    expect(e.subject).toMatch(/Mínimo 3/);
    expect(e.body).toMatch(/Mínimo 3/);
    expect(e.windowStart).toMatch(/HH:MM/);
  });

  it("exige mínima <= máxima, número válido e variável conhecida", () => {
    const base = toDraft(CONFIG);
    expect(validateDraft({ ...base, delayMinS: "9" }).delayMinS).toMatch(/maior que a máxima/);
    expect(validateDraft({ ...base, batchSize: "" }).batchSize).toBeDefined();
    expect(validateDraft({ ...base, body: "Oi {{foo}}" }).body).toMatch(/\{\{foo\}\}/);
    expect(unknownVariables("{{ situacao }} {{x}}")).toEqual(["x"]);
  });

  it("mapeia campos do back para o rascunho", () => {
    expect(mapApiFields({ delayMinMs: "ruim", body: "var" })).toEqual({ delayMinS: "ruim", body: "var" });
  });
});

describe("mensagem e utilitários", () => {
  it("preview com dados fictícios e inserção no cursor", () => {
    expect(renderPreview("{{tipoSanguineo}} {{situacao}} {{zzz}}")).toBe("O- Crítico {{zzz}}");
    expect(insertAtCursor("abcd", 2, 2, "X")).toEqual({ value: "abXcd", cursor: 3 });
    expect(insertAtCursor("abcd", 1, 3, "X")).toEqual({ value: "aXd", cursor: 2 });
  });

  it("separa e-mails por vírgula, ; e linha", () => {
    expect(parseEmailList("a@b.com, c@d.com;\ne@f.com  ")).toEqual(["a@b.com", "c@d.com", "e@f.com"]);
  });

  it("mensagens de erro claras (503/502/429/409)", () => {
    expect(notifErrorMessage(new ApiError("x", 503, "MAILER_DISABLED"))).toMatch(/SMTP/);
    expect(notifErrorMessage(new ApiError("x", 502, "SEND_FAILED", undefined, undefined, { reason: "auth" }))).toMatch(/\(auth\)/);
    expect(notifErrorMessage(new ApiError("x", 429, "RATE_LIMITED"))).toMatch(/Aguarde/);
    expect(notifErrorMessage(new ApiError("x", 409, "EMAIL_CONTENT_EXPIRED"))).toMatch(/expirou/);
    expect(notifErrorMessage(new Error("boom"))).toBe("boom");
  });
});
