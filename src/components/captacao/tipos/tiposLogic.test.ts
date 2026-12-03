import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import {
  MSG_NAME_DUPLICATE, MSG_NAME_REQUIRED, deleteCopy, previewText, selectableTypes, toTypePayload, typeConflictOf, typeInUseCount, typeNameKey, usageText, validateTypeName,
} from "./tiposLogic";

const t = (id: number, nome: string, over: Partial<ActionTypeDto> = {}): ActionTypeDto => ({
  id, nome, descricao: null, ativo: true, campaignCount: 0, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...over,
});

describe("tiposLogic", () => {
  it("typeNameKey ignora acento, caixa e espaços repetidos (igual ao back)", () => {
    expect(typeNameKey("  Mutirão   DE  Verão ")).toBe("mutirao de verao");
  });

  it("validateTypeName: vazio, curto, repetido (mesmo com outra grafia) e o próprio nome na edição", () => {
    const all = [t(1, "Mutirão"), t(2, "Campanha online")];
    expect(validateTypeName("   ", all)).toBe(MSG_NAME_REQUIRED);
    expect(validateTypeName("A", all)).toMatch(/ao menos 2/);
    expect(validateTypeName("mutirao", all)).toBe(MSG_NAME_DUPLICATE);
    expect(validateTypeName("Mutirão", all, 1)).toBeNull();
    expect(validateTypeName("Feira", all)).toBeNull();
  });

  it("toTypePayload apara e normaliza espaços; descrição vazia vira null", () => {
    expect(toTypePayload("  Feira   de  saúde ", "   ")).toEqual({ nome: "Feira de saúde", descricao: null });
    expect(toTypePayload("Feira", " Em escolas ")).toEqual({ nome: "Feira", descricao: "Em escolas" });
  });

  it("textos: uso, pré-visualização e tipos selecionáveis (o atual aparece mesmo inativo)", () => {
    expect([0, 1, 3].map(usageText)).toEqual(["Nenhuma", "1 campanha", "3 campanhas"]);
    expect(previewText(" Mutirão ", " Coleta ")).toBe("Mutirão: Coleta");
    expect(previewText("Mutirão", null)).toBe("Mutirão");
    const all = [t(1, "A"), t(2, "B", { ativo: false }), t(3, "C", { ativo: false })];
    expect(selectableTypes(all).map((x) => x.id)).toEqual([1]);
    expect(selectableTypes(all, 3).map((x) => x.id)).toEqual([1, 3]);
  });

  it("typeConflictOf lê o 409 (código ou campo nome) e o tipo existente; outros erros não", () => {
    const existing = t(9, "Mutirão");
    expect(typeConflictOf(new ApiError("x", 409, "ACTION_TYPE_CONFLICT", { nome: "repetido" }, undefined, { existing }))?.existing?.id).toBe(9);
    expect(typeConflictOf(new ApiError("x", 409, "ACTION_TYPE_CONFLICT"))?.existing).toBeNull();
    expect(typeConflictOf(new ApiError("x", 409, undefined, { nome: "repetido" }))).not.toBeNull();
    expect(typeConflictOf(new ApiError("x", 400, "ACTION_TYPE_CONFLICT"))).toBeNull();
    expect(typeConflictOf(new ApiError("x", 409, "OTHER"))).toBeNull();
    expect(typeConflictOf(new Error("rede"))).toBeNull();
  });

  it("typeInUseCount lê campaignCount do 409 TYPE_IN_USE", () => {
    expect(typeInUseCount(new ApiError("x", 409, "TYPE_IN_USE", undefined, undefined, { campaignCount: 4 }))).toBe(4);
    expect(typeInUseCount(new ApiError("x", 409, "TYPE_IN_USE"))).toBe(0);
    expect(typeInUseCount(new ApiError("x", 404, "TYPE_IN_USE"))).toBeNull();
    expect(typeInUseCount(new Error("x"))).toBeNull();
  });

  it("deleteCopy: sem uso exclui; em uso oferece desativar (ou Entendi se já inativo)", () => {
    expect(deleteCopy(t(1, "Feira"))).toMatchObject({ inUse: false, title: "Excluir tipo de ação?", text: "O tipo Feira será excluído. Nenhuma campanha usa este tipo.", confirmLabel: "Excluir tipo", cancelLabel: "Cancelar" });
    const used = deleteCopy(t(1, "Feira", { campaignCount: 3 }));
    expect(used).toMatchObject({ inUse: true, title: "Não é possível excluir", cancelLabel: "Voltar", confirmLabel: "Desativar tipo" });
    expect(used.text).toBe("O tipo Feira é usado em 3 campanhas. Para que ele não apareça mais como opção, desative-o. As campanhas que já o usam continuam como estão.");
    expect(deleteCopy(t(1, "Feira", { campaignCount: 1, ativo: false }))).toMatchObject({ confirmLabel: "Entendi" });
    expect(deleteCopy(t(1, "Feira", { campaignCount: 1 })).text).toContain("em 1 campanha.");
  });
});
