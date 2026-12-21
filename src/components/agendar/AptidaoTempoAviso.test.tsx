import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AptidaoTempoAviso } from "./AptidaoTempoAviso";
import { formatDateKey } from "./aptidaoTempoFormat";

const r = (p: Partial<Parameters<typeof AptidaoTempoAviso>[0]["result"] & object> = {}) =>
  ({ found: true, status: null, proximaDoacao: null, semCpfNoBanco: false, maeMascarada: null, ...p }) as never;

describe("AptidaoTempoAviso", () => {
  afterEach(cleanup);
  it("formata a data sem fuso", () => expect(formatDateKey("2026-12-21")).toBe("21/12/2026"));

  it("INAPTO_TEMPO: aviso com a data da próxima doação", () => {
    render(<AptidaoTempoAviso result={r({ status: "INAPTO_TEMPO", proximaDoacao: "2027-01-05" })} />);
    const box = screen.getByRole("status");
    expect(box.textContent).toContain("a partir de 05/01/2027");
    expect(box.textContent).toContain("Você pode continuar o agendamento");
  });

  it("APTO: aviso verde", () => {
    render(<AptidaoTempoAviso result={r({ status: "APTO" })} />);
    expect(screen.getByRole("status").textContent).toContain("você já está apto(a) a doar por tempo");
  });

  it("semCpfNoBanco: aviso de CPF, junto do status", () => {
    render(<AptidaoTempoAviso result={r({ status: "APTO", semCpfNoBanco: true })} />);
    const t = screen.getByRole("status").textContent ?? "";
    expect(t).toContain("apto(a)");
    expect(t).toContain("Não encontramos CPF cadastrado");
    expect(t).toContain("peça ao cadastro (recepção) que inclua o seu CPF no seu cadastro");
  });

  it("maeMascarada: pede para confirmar o nome da mãe (mascarado), sem inventar nada quando não há", () => {
    const { rerender } = render(<AptidaoTempoAviso result={r({ status: "APTO", semCpfNoBanco: true, maeMascarada: "M**** D* S****" })} />);
    expect(screen.getByTestId("aptidao-mae").textContent).toContain("Confirme se esse é o nome da sua mãe:");
    expect(screen.getByTestId("aptidao-mae-nome").textContent).toBe("M**** D* S****");
    expect(screen.getByTestId("aptidao-mae").textContent).toContain("confira seus dados");
    rerender(<AptidaoTempoAviso result={r({ status: "APTO", maeMascarada: null })} />);
    expect(screen.queryByTestId("aptidao-mae")).toBeNull();
    rerender(<AptidaoTempoAviso result={r({ status: "APTO", semCpfNoBanco: false, maeMascarada: "M* S*" })} />);
    expect(screen.queryByTestId("aptidao-mae")).toBeNull();
    rerender(<AptidaoTempoAviso result={r({ found: false, maeMascarada: "X*" })} />);
    expect(screen.queryByTestId("aptidao-mae")).toBeNull();
  });

  it("sem resultado ou sem nada a dizer: não renderiza", () => {
    const { container, rerender } = render(<AptidaoTempoAviso result={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<AptidaoTempoAviso result={r({ found: false })} />);
    expect(container).toBeEmptyDOMElement();
  });
});
