import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { clearedFieldErrors, policyChangeNotice, splitServerError } from "./captacaoLogic";
import { makeAgenda } from "./testFixtures";

describe("lógica compartilhada do formulário da agenda (wizard e aba Dados)", () => {
  describe("clearedFieldErrors", () => {
    it("remove só os campos alterados, sem mutar o original", () => {
      const prev = { name: "a", slug: "b" };
      expect(clearedFieldErrors(prev, { name: "x" })).toEqual({ slug: "b" });
      expect(prev).toEqual({ name: "a", slug: "b" });
    });

    it("mudar o modo de e-mail limpa o erro do CPF; mudar requiredFields limpa o de cada campo pedido", () => {
      const prev = { "requiredFields.cpf": "c", "requiredFields.phone": "p", "requiredFields.birthDate": "b", donorEmailMode: "d" };
      expect(clearedFieldErrors(prev, { donorEmailMode: "OFF" })).toEqual({ "requiredFields.phone": "p", "requiredFields.birthDate": "b" });
      expect(clearedFieldErrors(prev, { requiredFields: { phone: "OFF", cpf: "OFF", birthDate: "OFF" } })).toEqual({ donorEmailMode: "d" });
    });
  });

  describe("splitServerError", () => {
    it("recusa de consentimento vira mensagem única", () => {
      const r = splitServerError(new ApiError("x", 409, "CONSENT_OUTDATED"));
      expect(r.consentMessage).toMatch(/consentimento foi atualizado/);
      expect(r.known).toEqual({});
      expect(r.unknown).toEqual([]);
    });

    it("separa campos conhecidos do formulário dos desconhecidos", () => {
      const r = splitServerError(new ApiError("Inválido", 400, "VALIDATION_ERROR", { slug: "Em uso", "requiredFields.cpf": "CPF", outro: "Campo estranho" }));
      expect(r.consentMessage).toBeNull();
      expect(r.known).toEqual({ slug: "Em uso", "requiredFields.cpf": "CPF" });
      expect(r.unknown).toEqual(["Campo estranho"]);
    });

    it("erro sem campos (ou que não é ApiError) não tem nada a destacar", () => {
      expect(splitServerError(new Error("boom"))).toEqual({ consentMessage: null, known: {}, unknown: [] });
      expect(splitServerError(new ApiError("Falha", 500))).toEqual({ consentMessage: null, known: {}, unknown: [] });
    });
  });

  describe("policyChangeNotice", () => {
    const change = (pendingConfirmations: number) => ({
      from: { donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" } as const,
      to: { donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" } as const,
      pendingConfirmations,
    });

    it("sem mudança ou sem pendentes: nada a avisar", () => {
      expect(policyChangeNotice(makeAgenda())).toBeNull();
      expect(policyChangeNotice({ ...makeAgenda(), deliveryPolicyChange: change(0) })).toBeNull();
    });

    it("singular e plural", () => {
      expect(policyChangeNotice({ ...makeAgenda(), deliveryPolicyChange: change(1) })?.description).toMatch(/^1 pedido pendente continua valendo/);
      expect(policyChangeNotice({ ...makeAgenda(), deliveryPolicyChange: change(3) })).toEqual({
        title: "Política de e-mail alterada",
        description: "3 pedidos pendentes continuam valendo; a mudança vale para os novos agendamentos.",
      });
    });
  });
});
