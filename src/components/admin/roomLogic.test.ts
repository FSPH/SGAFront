import { describe, it, expect } from "vitest";
import { alternationText, initialsOf, occupancyText, occupantsButtonLabel, parseOperatorLimit, roomTypeLabel } from "./roomLogic";

const room = (o: object) => ({ unit_id: 1, name: "Coleta 1", room_type: "sala", max_capacity: 1, ...o });

describe("roomLogic", () => {
  it("texto de ocupação", () => {
    expect(occupancyText(room({}) as never)).toBe("Sem ocupante");
    expect(occupancyText(room({ occupants: [{ operator_id: 1 }, { operator_id: 2 }], max_operators: 3 }) as never)).toBe("2 de 3");
    expect(occupancyText(room({ occupants: [{ operator_id: 1 }] }) as never, 2)).toBe("1 de 2");
  });
  it("botão de ocupantes", () => {
    expect(occupantsButtonLabel(1)).toBe("Ocupante (1)");
    expect(occupantsButtonLabel(0)).toBe("Ocupantes (0)");
  });
  it("iniciais, tipo e alternância", () => {
    expect(initialsOf("Mirela Costa Lima")).toBe("MC");
    expect(roomTypeLabel("consultorio")).toBe("Consultório");
    expect(alternationText(0)).toBe("desligada");
    expect(alternationText(1)).toBe("chama 1 normal após 1 prioridade seguida");
    expect(alternationText(3)).toBe("chama 1 normal após 3 prioridades seguidas");
  });
  it("limite de operadores: vazio usa o padrão, inteiro >= 1, resto é inválido", () => {
    expect(parseOperatorLimit("")).toBeNull();
    expect(parseOperatorLimit(" 3 ")).toBe(3);
    expect(parseOperatorLimit("0")).toBeUndefined();
    expect(parseOperatorLimit("1.5")).toBeUndefined();
    expect(parseOperatorLimit("x")).toBeUndefined();
  });
});
