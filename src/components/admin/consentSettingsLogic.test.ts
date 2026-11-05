import { describe, it, expect } from "vitest";
import { makeConsent } from "@/components/captacao/testFixtures";
import { isConsentDirty, normalizeConsentText, toConsentDraft, toConsentInput, validateApprovalRef, validateConsentDraft } from "./consentSettingsLogic";

describe("consentSettingsLogic", () => {
  it("normalizeConsentText: branco vira null; o resto vai exatamente como digitado (sem trim)", () => {
    expect(normalizeConsentText("")).toBeNull();
    expect(normalizeConsentText("  \n\t")).toBeNull();
    expect(normalizeConsentText("  texto \n")).toBe("  texto \n");
  });

  it("toConsentDraft/toConsentInput: ida e volta com null <-> vazio e ifVersion repassada", () => {
    expect(toConsentDraft(null)).toEqual({ privacyNotice: "", healthConsentText: "", guardianConsentText: "" });
    const draft = toConsentDraft(makeConsent({ healthConsentText: null }));
    expect(draft.healthConsentText).toBe("");
    expect(toConsentInput(draft, "G-3")).toMatchObject({ healthConsentText: null, ifVersion: "G-3" });
    expect(toConsentInput(toConsentDraft(null), null)).toEqual({ privacyNotice: null, healthConsentText: null, guardianConsentText: null, ifVersion: null });
    expect(toConsentInput(draft, "G-3")).not.toHaveProperty("consentVersion");
  });

  it("isConsentDirty compara já normalizado: branco no lugar de null não é mudança", () => {
    const c = makeConsent({ healthConsentText: null });
    expect(isConsentDirty(toConsentDraft(c), c)).toBe(false);
    expect(isConsentDirty({ ...toConsentDraft(c), healthConsentText: "   " }, c)).toBe(false);
    expect(isConsentDirty({ ...toConsentDraft(c), healthConsentText: "Novo" }, c)).toBe(true);
    expect(isConsentDirty({ ...toConsentDraft(c), privacyNotice: "" }, c)).toBe(true);
    expect(isConsentDirty({ privacyNotice: "a", healthConsentText: "", guardianConsentText: "" }, null)).toBe(true);
    expect(isConsentDirty(toConsentDraft(null), null)).toBe(false);
  });

  it("validateConsentDraft: aviso preenchido exige o mínimo; vazio passa; teto vale para os três", () => {
    const base = { privacyNotice: "", healthConsentText: "", guardianConsentText: "" };
    expect(validateConsentDraft(base)).toEqual({});
    expect(validateConsentDraft({ ...base, privacyNotice: "x".repeat(199) }).privacyNotice).toMatch(/ao menos 200 caracteres \(tem 199\)/);
    expect(validateConsentDraft({ ...base, privacyNotice: "x".repeat(200) })).toEqual({});
    expect(validateConsentDraft({ ...base, privacyNotice: `${" ".repeat(50)}${"x".repeat(100)}` }).privacyNotice).toBeDefined();
    const limits = { privacyNoticeMin: 10, textMax: 20 };
    expect(validateConsentDraft({ privacyNotice: "x".repeat(21), healthConsentText: "y".repeat(21), guardianConsentText: "texto com vinte char" }, limits)).toEqual({
      privacyNotice: "Máximo de 20 caracteres.", healthConsentText: "Máximo de 20 caracteres.",
    });
  });

  it("validateConsentDraft: saúde e responsável preenchidos exigem 20 caracteres após trim, com mensagem por campo", () => {
    const base = { privacyNotice: "", healthConsentText: "", guardianConsentText: "" };
    expect(validateConsentDraft({ ...base, healthConsentText: "x".repeat(19), guardianConsentText: `  ${"y".repeat(19)}  ` })).toEqual({
      healthConsentText: "O consentimento de dados de saúde deve ter ao menos 20 caracteres (tem 19).",
      guardianConsentText: "O consentimento do responsável legal deve ter ao menos 20 caracteres (tem 19).",
    });
    expect(validateConsentDraft({ ...base, healthConsentText: "x".repeat(20), guardianConsentText: "   " })).toEqual({});
  });

  it("approvalRef: omitido se vazio/branco, aparado se preenchido; teto de 200", () => {
    const d = toConsentDraft(null);
    expect(toConsentInput(d, null, "   ")).not.toHaveProperty("approvalRef");
    expect(toConsentInput(d, null)).not.toHaveProperty("approvalRef");
    expect(toConsentInput(d, "G-1", " JUR-9 ")).toMatchObject({ approvalRef: "JUR-9", ifVersion: "G-1" });
    expect(validateApprovalRef("x".repeat(200))).toBeNull();
    expect(validateApprovalRef("x".repeat(201))).toMatch(/Máximo de 200/);
  });
});
