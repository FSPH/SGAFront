import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { finishOptionCopy, hasActiveTicketOf, operatorActionErrorMessage } from "./operatorActions";

describe("hasActiveTicketOf", () => {
  it("true para senha called/in_service do próprio operador", () => {
    for (const status of ["called", "in_service"]) {
      expect(hasActiveTicketOf([{ status, operatorId: 7 }], 7)).toBe(true);
    }
  });

  it("false para outros status, outro operador, lista vazia ou usuário desconhecido", () => {
    expect(hasActiveTicketOf([{ status: "absent", operatorId: 7 }], 7)).toBe(false);
    expect(hasActiveTicketOf([{ status: "paused", operatorId: 7 }], 7)).toBe(false); // pausada não segura a ociosidade
    expect(hasActiveTicketOf([{ status: "in_service", operatorId: 8 }], 7)).toBe(false);
    expect(hasActiveTicketOf([{ status: "in_service" }], 7)).toBe(false);
    expect(hasActiveTicketOf([], 7)).toBe(false);
    expect(hasActiveTicketOf([{ status: "in_service", operatorId: 7 }], null)).toBe(false);
  });
});

describe("operatorActionErrorMessage", () => {
  it("usa a mensagem da API (409 INVALID_TICKET_STATUS, 403...)", () => {
    expect(operatorActionErrorMessage(new ApiError("Esta senha mudou de situação", 409, "INVALID_TICKET_STATUS"))).toBe("Esta senha mudou de situação");
    expect(operatorActionErrorMessage(new ApiError("Você precisa estar na sala", 403))).toBe("Você precisa estar na sala");
  });

  it("falha de rede/desconhecida cai em mensagem genérica", () => {
    expect(operatorActionErrorMessage(new TypeError("Failed to fetch"))).toMatch(/Não foi possível concluir a ação/);
    expect(operatorActionErrorMessage(new ApiError("", 500))).toMatch(/Não foi possível concluir a ação/);
  });
});

describe('finishOptionCopy', () => {
  it('rotula próxima etapa quando há próxima etapa', () => {
    expect(finishOptionCopy(true).label).toBe('Passar para a próxima etapa');
  });
  it('rotula conclusão na última etapa', () => {
    expect(finishOptionCopy(false).label).toBe('Concluir atendimento');
  });
  it('usa rótulo neutro quando o dado não existe', () => {
    expect(finishOptionCopy(undefined).label).toBe('Finalizar e passar para frente');
  });
});
