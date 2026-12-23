import { describe, expect, it } from "vitest";
import { displayCardStatus, isAnnounceableCall, isClosedCall } from "./displayCalls";

describe("isAnnounceableCall", () => {
  it("anuncia só senha chamada", () => {
    expect(isAnnounceableCall({ status: "called" })).toBe(true);
    expect(isAnnounceableCall({ status: "CHAMADO" })).toBe(true);
  });
  it("histórico (finalizada, ausente, em atendimento, espera) nunca anuncia", () => {
    for (const status of ["finished", "absent", "in_service", "waiting", "unfit", "cancelled", "", null, undefined]) {
      expect(isAnnounceableCall({ status })).toBe(false);
    }
  });
});

describe("isClosedCall (não pode seguir como chamada atual)", () => {
  it("cancelada, atendida, inapta, perdida e ausente saíram do fluxo", () => {
    for (const status of ["cancelled", "CANCELLED", "finished", "unfit", "perdida", "absent", "finalizado", "ausente"]) {
      expect(isClosedCall({ status }), status).toBe(true);
    }
  });
  it("flags legadas de finalização também fecham", () => {
    expect(isClosedCall({ status: "called", atendido: true })).toBe(true);
    expect(isClosedCall({ status: "called", is_finished: 1 })).toBe(true);
  });
  it("chamada, em atendimento, pausada e em espera seguem abertas", () => {
    for (const status of ["called", "in_service", "paused", "waiting"]) expect(isClosedCall({ status }), status).toBe(false);
  });
});

describe("displayCardStatus (selo do histórico do painel)", () => {
  const label = (status: string | null | undefined, extra: object = {}) => displayCardStatus({ status, ...extra }).label;

  it("cancelada mostra CANCELADA (sem motivo), nunca EM ESPERA", () => {
    expect(label("cancelled")).toBe("CANCELADA");
    expect(label("cancelled", { notes: "motivo pessoal" } as object)).toBe("CANCELADA");
  });

  it("cada status do back tem rótulo próprio", () => {
    expect(label("finished")).toBe("ATENDIDO");
    expect(label("unfit")).toBe("FINALIZADO");
    expect(label("perdida")).toBe("EXPIRADA");
    expect(label("absent")).toBe("AUSENTE");
    expect(label("in_service")).toBe("EM ATENDIMENTO");
    expect(label("called")).toBe("CHAMADO");
    expect(label("paused")).toBe("PAUSADO");
    expect(label("waiting")).toBe("EM ESPERA");
  });

  it("aliases e flags legados do histórico salvo na TV continuam valendo", () => {
    expect(label("finalizado")).toBe("ATENDIDO");
    expect(label("ausente")).toBe("AUSENTE");
    expect(label("called", { atendido: true })).toBe("ATENDIDO");
    expect(label("", { emAtendimento: true })).toBe("EM ATENDIMENTO");
  });

  it("só waiting é EM ESPERA: status final ou desconhecido nunca cai nele", () => {
    for (const status of ["cancelled", "unfit", "perdida", "finished", "absent", "lost", "algo_novo", "", null, undefined]) {
      expect(label(status), String(status)).not.toBe("EM ESPERA");
    }
    expect(label("algo_novo")).toBe("SEM STATUS");
  });

  it("todo selo tem classes de cor", () => {
    for (const status of ["cancelled", "unfit", "perdida", "finished", "waiting", "xyz"]) expect(displayCardStatus({ status }).tone).toMatch(/bg-.+text-.+border-/);
  });
});
