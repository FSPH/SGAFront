import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AptidaoTempoAviso } from "./AptidaoTempoAviso";
import { formatDateKey } from "./aptidaoTempoFormat";

const r = (p: Partial<Parameters<typeof AptidaoTempoAviso>[0]["result"] & object> = {}) =>
  ({ found: true, status: null, proximaDoacao: null, semCpfNoBanco: false, ...p }) as never;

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
    expect(t).toContain("peça para cadastrar o seu CPF");
  });

  it("sem resultado ou sem nada a dizer: não renderiza", () => {
    const { container, rerender } = render(<AptidaoTempoAviso result={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<AptidaoTempoAviso result={r({ found: false })} />);
    expect(container).toBeEmptyDOMElement();
  });
});
