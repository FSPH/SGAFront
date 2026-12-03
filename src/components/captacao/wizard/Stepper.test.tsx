import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Stepper } from "./Stepper";

afterEach(cleanup);
const steps = [{ id: "a", label: "Primeira" }, { id: "b", label: "Segunda" }, { id: "c", label: "Terceira" }];

describe("Stepper", () => {
  it("padrão: etapas anteriores aparecem como concluídas", () => {
    render(<Stepper steps={steps} current={2} maxReached={2} onSelect={vi.fn()} />);
    expect(screen.getAllByText(/\(concluída\)/)).toHaveLength(2);
  });

  it("showDone=false (navegação por seções): sem visto nem 'concluída'; todas clicáveis menos a atual", () => {
    const onSelect = vi.fn();
    render(<Stepper steps={steps} current={1} maxReached={2} showDone={false} navLabel="Seções" onSelect={onSelect} />);
    expect(screen.queryByText(/\(concluída\)/)).toBeNull();
    expect(screen.getByRole("navigation", { name: "Seções" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Terceira/ }));
    expect(onSelect).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole("button", { name: /Primeira/ }));
    expect(onSelect).toHaveBeenLastCalledWith(0);
    expect(screen.queryByRole("button", { name: /Segunda/ })).toBeNull();
  });

  it("etapa com erro é sinalizada em texto", () => {
    render(<Stepper steps={steps} current={0} maxReached={2} invalidSteps={new Set([2])} onSelect={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Terceira.*\(com erro\)/ })).toBeInTheDocument();
  });
});
