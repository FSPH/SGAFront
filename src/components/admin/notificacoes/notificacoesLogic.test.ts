import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import {
  insertAtCursor, mapApiFields, msToSeconds, notifErrorMessage, parseRecipientEntries, renderPreview, usaVariavelNome, secondsToMs, toDraft, toInput,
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

  it("separa e-mails por vírgula, ; e linha (sem nomes)", () => {
    expect(parseRecipientEntries("a@b.com, c@d.com;\ne@f.com  ")).toEqual([{ email: "a@b.com" }, { email: "c@d.com" }, { email: "e@f.com" }]);
    expect(parseRecipientEntries("a@b.com c@d.com")).toEqual([{ email: "a@b.com" }, { email: "c@d.com" }]);
  });

  it("lê o nome junto do e-mail: 'email, nome', 'Nome <email>' e nome antes do e-mail", () => {
    expect(parseRecipientEntries("ana@x.org, Ana Souza\nBruno Lima <bruno@x.org>\nCarla; carla@x.org")).toEqual([
      { email: "ana@x.org", nome: "Ana Souza" }, { email: "bruno@x.org", nome: "Bruno Lima" }, { email: "carla@x.org", nome: "Carla" },
    ]);
    expect(parseRecipientEntries("a@x.org, Ana, b@x.org, Beto")).toEqual([{ email: "a@x.org", nome: "Ana" }, { email: "b@x.org", nome: "Beto" }]);
  });

  it("nome não vaza para outra linha; linha só com nome e linhas vazias são ignoradas", () => {
    expect(parseRecipientEntries("a@x.org\n\nSó um nome\nb@x.org")).toEqual([{ email: "a@x.org" }, { email: "b@x.org" }]);
    expect(parseRecipientEntries("  \n")).toEqual([]);
  });

  it("mensagens de erro claras (503/502/429/409)", () => {
    expect(notifErrorMessage(new ApiError("x", 503, "MAILER_DISABLED"))).toMatch(/SMTP/);
    expect(notifErrorMessage(new ApiError("x", 503, "ESTOQUE_INDISPONIVEL"))).toMatch(/estoque/);
    expect(notifErrorMessage(new ApiError("x", 502, "SEND_FAILED", undefined, undefined, { reason: "auth" }))).toMatch(/\(auth\)/);
    expect(notifErrorMessage(new ApiError("x", 429, "RATE_LIMITED"))).toMatch(/Aguarde/);
    expect(notifErrorMessage(new ApiError("x", 409, "EMAIL_CONTENT_EXPIRED"))).toMatch(/expirou/);
    expect(notifErrorMessage(new Error("boom"))).toBe("boom");
  });
});

describe("variável {{nome}}", () => {
  it("preenche com nome fictício e detecta uso no texto", () => {
    expect(renderPreview("Oi {{nome}}!")).toBe("Oi Maria Souza!");
    expect(usaVariavelNome("x", "Oi {{ nome }}")).toBe(true);
    expect(usaVariavelNome("sem", "variável")).toBe(false);
  });
});
