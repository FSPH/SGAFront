import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { WeekdayPicker } from "./WeekdayPicker";

afterEach(cleanup);

function Harness({ initial = [] as number[], single = false, onChange = vi.fn() }) {
  const [value, setValue] = useState<number[]>(initial);
  return <WeekdayPicker label="Dias" single={single} value={value} onChange={(v) => { setValue(v); onChange(v); }} />;
}

describe("WeekdayPicker", () => {
  it("renderiza os 7 dias num grupo rotulado, com nome completo acessível e abreviação visível", () => {
    render(<Harness />);
    const group = screen.getByRole("group", { name: "Dias" });
    expect(group).toBeInTheDocument();
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Domingo" })).toHaveTextContent("Dom");
    expect(screen.getByRole("button", { name: "Sábado" })).toHaveTextContent("Sáb");
  });

  it("alterna vários dias (aria-pressed) e devolve a lista ordenada", () => {
    const onChange = vi.fn();
    render(<Harness initial={[3]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Segunda-feira" }));
    expect(onChange).toHaveBeenLastCalledWith([1, 3]);
    expect(screen.getByRole("button", { name: "Segunda-feira" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Quarta-feira" }));
    expect(onChange).toHaveBeenLastCalledWith([1]);
    expect(screen.getByRole("button", { name: "Quarta-feira" })).toHaveAttribute("aria-pressed", "false");
  });

  it("no modo único troca o dia em vez de acumular", () => {
    const onChange = vi.fn();
    render(<Harness single initial={[1]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Sexta-feira" }));
    expect(onChange).toHaveBeenLastCalledWith([5]);
    expect(screen.getByRole("button", { name: "Segunda-feira" })).toHaveAttribute("aria-pressed", "false");
  });

  it("setas movem o foco entre os dias, com volta circular", () => {
    render(<Harness />);
    const sat = screen.getByRole("button", { name: "Sábado" });
    sat.focus();
    fireEvent.keyDown(sat, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Domingo" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(sat).toHaveFocus();
  });
});
