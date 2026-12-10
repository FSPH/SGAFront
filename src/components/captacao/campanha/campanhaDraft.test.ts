import { describe, expect, it, vi } from "vitest";
import { purgeCampanhaDrafts } from "@/utils/campanhaDraftPurge";
import { DRAFT_TTL_MS, DRAFT_VERSION, draftKey, localStorageDraft, noopDraftStorage, normalizeDraftUserId, parseDraft, serializeDraft } from "./campanhaDraft";
import { withoutGoalIds } from "./campanhaGoals";
import { toForm, type CampanhaForm } from "./campanhaLogic";
import { makeCampanha } from "./testFixtures";

const NOW = 1_800_000_000_000;
/** Rascunho é de campanha nova: as metas vão sem os ids da campanha de origem. */
const withCopy = (f: CampanhaForm): CampanhaForm => ({ ...f, customGoals: withoutGoalIds(f.customGoals) });
const filled = () => ({ ...toForm(null), name: "Mutirão", partner: { id: 4, name: "Igreja", active: true, address: { addressLine: "Rua X" } } as never });

describe("campanhaDraft", () => {
  it("round-trip sem o endereço do parceiro", () => {
    const raw = serializeDraft(filled(), NOW);
    expect(raw).not.toContain("Rua X");
    const back = parseDraft(raw, NOW + 1000)!;
    expect(back.name).toBe("Mutirão");
    expect(back.partner).toEqual({ id: 4, name: "Igreja", active: true });
  });

  it("rejeita expirado, versão errada, JSON ruim e formato inválido", () => {
    const raw = serializeDraft(toForm(null), NOW);
    expect(parseDraft(raw, NOW + DRAFT_TTL_MS + 1)).toBeNull();
    expect(parseDraft(raw, NOW - 10)).toBeNull();
    expect(parseDraft(JSON.stringify({ v: DRAFT_VERSION + 1, savedAt: NOW, form: toForm(null) }), NOW)).toBeNull();
    expect(parseDraft("{nope", NOW)).toBeNull();
    expect(parseDraft(null, NOW)).toBeNull();
    expect(parseDraft("[]", NOW)).toBeNull();
    const bad = (patch: object) => JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: { ...toForm(null), ...patch } });
    expect(parseDraft(bad({ name: 5 }), NOW)).toBeNull();
    expect(parseDraft(bad({ partner: { id: "x" } }), NOW)).toBeNull();
    expect(parseDraft(bad({ customGoals: { metas: [{ nome: 1 }], situacoes: [] } }), NOW)).toBeNull();
    expect(parseDraft(bad({ customGoals: null }), NOW)).toBeNull();
    expect(parseDraft(JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: null }), NOW)).toBeNull();
  });

  it("dados pedidos ao doador: round-trip; rascunho antigo sem a chave usa o padrão; valor inválido descarta", () => {
    const f = { ...toForm(null), requiredFields: { phone: "OPTIONAL", cpf: "REQUIRED", birthDate: "OFF" } as const };
    expect(parseDraft(serializeDraft(f, NOW), NOW)?.requiredFields).toEqual(f.requiredFields);
    const legacy: Record<string, unknown> = { ...toForm(null) };
    delete legacy.requiredFields;
    const old = JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: legacy });
    expect(parseDraft(old, NOW)?.requiredFields).toEqual({ phone: "REQUIRED", cpf: "OFF", birthDate: "OFF" });
    const bad = (requiredFields: unknown) => JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: { ...toForm(null), requiredFields } });
    expect(parseDraft(bad(null), NOW)).toBeNull();
    expect(parseDraft(bad({ phone: "REQUIRED" }), NOW)).toBeNull();
    expect(parseDraft(bad({ phone: "X", cpf: "OFF", birthDate: "OFF" }), NOW)).toBeNull();
  });

  it("metas personalizadas: round-trip sem ids; rascunho antigo (sem a chave) fica sem metas; legado de tipo sanguíneo é ignorado", () => {
    const f = { ...toForm(makeCampanha()), name: "Mutirão" };
    const back = parseDraft(serializeDraft(withCopy(f), NOW), NOW)!;
    expect(back.customGoals.metas[0]).toMatchObject({ id: null, nome: "Tipo sanguíneo", perguntar: true });
    expect(back.customGoals.metas[0].opcoes.map((o) => o.nome)).toEqual(["O-", "A+", "B+"]);
    expect(back.customGoals.situacoes[0]).toMatchObject({ id: null, nome: "Primeira doação", meta: "50" });
    const old: Record<string, unknown> = { ...toForm(null), goalByBloodType: { "O-": "1" }, priorityBloodTypes: ["O-"] };
    delete old.customGoals;
    const parsed = parseDraft(JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: old }), NOW)!;
    expect(parsed.customGoals).toEqual({ metas: [], situacoes: [] });
    expect(parsed).not.toHaveProperty("goalByBloodType");
  });

  it("descarta chaves desconhecidas", () => {
    const raw = JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: { ...toForm(null), cpf: "123" } });
    expect(parseDraft(raw, NOW)).not.toHaveProperty("cpf");
  });

  it("chave por usuário; sem id válido não há chave", () => {
    expect(draftKey()).toBeNull();
    expect(draftKey("")).toBeNull();
    expect(draftKey("abc")).toBeNull();
    expect(draftKey(NaN)).toBeNull();
    expect(draftKey(7)).toBe("acorde:campanha-draft:v1:7");
    expect(draftKey("7")).toBe("acorde:campanha-draft:v1:7");
    expect(normalizeDraftUserId({})).toBeNull();
  });

  it("não persiste observações internas nem orçamento; TTL de 72h", () => {
    const f = { ...toForm(null), name: "X", internalNotes: "segredo", budgetPlanned: "100", budgetActual: "90" };
    const raw = serializeDraft(f, NOW, 7);
    expect(raw).not.toContain("segredo");
    const back = parseDraft(raw, NOW + 1000, 7)!;
    expect([back.internalNotes, back.budgetPlanned, back.budgetActual]).toEqual(["", "", ""]);
    expect(DRAFT_TTL_MS).toBe(72 * 3600 * 1000);
  });

  it("valida o dono (uid) ao ler", () => {
    const raw = serializeDraft(toForm(null), NOW, 7);
    expect(parseDraft(raw, NOW, 7)).not.toBeNull();
    expect(parseDraft(raw, NOW, 8)).toBeNull();
    expect(parseDraft(raw, NOW, null)).toBeNull();
    expect(parseDraft(serializeDraft(toForm(null), NOW), NOW, 7)).toBeNull();
  });

  it("trunca textos acima dos limites", () => {
    const raw = JSON.stringify({ v: DRAFT_VERSION, savedAt: NOW, form: { ...toForm(null), name: "a".repeat(500), city: "b".repeat(500) } });
    const back = parseDraft(raw, NOW)!;
    expect(back.name).toHaveLength(150);
    expect(back.city).toHaveLength(100);
  });

  it("purgeCampanhaDrafts remove só as chaves de rascunho e tolera falha", () => {
    localStorage.setItem("acorde:campanha-draft:v1:1", "a");
    localStorage.setItem("acorde:campanha-draft:v1:2", "b");
    localStorage.setItem("outra", "c");
    purgeCampanhaDrafts();
    expect(localStorage.getItem("acorde:campanha-draft:v1:1")).toBeNull();
    expect(localStorage.getItem("acorde:campanha-draft:v1:2")).toBeNull();
    expect(localStorage.getItem("outra")).toBe("c");
    localStorage.removeItem("outra");
    const spy = vi.spyOn(Storage.prototype, "key").mockImplementation(() => { throw new Error("no"); });
    localStorage.setItem("x", "1");
    expect(() => purgeCampanhaDrafts()).not.toThrow();
    spy.mockRestore();
    localStorage.removeItem("x");
  });

  it("noopDraftStorage não guarda nada", () => {
    noopDraftStorage.set("x");
    expect(noopDraftStorage.get()).toBeNull();
    expect(() => noopDraftStorage.remove()).not.toThrow();
  });

  it("localStorageDraft grava, lê, remove e tolera falhas", () => {
    const s = localStorageDraft("k-test");
    s.set("x");
    expect(s.get()).toBe("x");
    s.remove();
    expect(s.get()).toBeNull();
    const spies = [
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("no"); }),
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); }),
      vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => { throw new Error("no"); }),
    ];
    expect(s.get()).toBeNull();
    expect(() => s.set("y")).not.toThrow();
    expect(() => s.remove()).not.toThrow();
    spies.forEach((x) => x.mockRestore());
  });
});
