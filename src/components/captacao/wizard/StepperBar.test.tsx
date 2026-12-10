import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StepperBar } from "./StepperBar";

afterEach(cleanup);

const steps = [{ id: "a", label: "Primeira" }, { id: "b", label: "Segunda" }, { id: "c", label: "Terceira" }];

describe("Stepper", () => {
  it("marca só a etapa atual com aria-current=step e informa o progresso", () => {
    render(<StepperBar steps={steps} current={1} maxReached={1} onSelect={vi.fn()} />);
    const current = document.querySelectorAll("[aria-current='step']");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Segunda");
    expect(screen.getByText(/Etapa 2 de 3: Segunda/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /Progresso/ })).toBeInTheDocument();
  });

  it("só permite voltar às etapas já liberadas", () => {
    const onSelect = vi.fn();
    render(<StepperBar steps={steps} current={1} maxReached={1} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /Primeira/ }));
    expect(onSelect).toHaveBeenCalledWith(0);
    // A terceira ainda não foi liberada e a atual não é botão.
    expect(screen.queryByRole("button", { name: /Terceira/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Segunda/ })).not.toBeInTheDocument();
  });

  it("mantém os rótulos de acessibilidade do wizard admin por padrão e aceita outros por props", () => {
    const { rerender } = render(<StepperBar steps={steps} current={0} maxReached={0} onSelect={vi.fn()} />);
    expect(screen.getByRole("navigation", { name: "Etapas da agenda" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progresso do cadastro da agenda" })).toBeInTheDocument();
    rerender(<StepperBar steps={steps} current={0} maxReached={0} onSelect={vi.fn()} navLabel="Etapas do agendamento" progressLabel="Progresso do agendamento" />);
    expect(screen.getByRole("navigation", { name: "Etapas do agendamento" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progresso do agendamento" })).toBeInTheDocument();
  });

  it("sinaliza etapas com erro por ícone e texto (não só cor), exceto a atual", () => {
    render(<StepperBar steps={steps} current={1} maxReached={2} onSelect={vi.fn()} invalidSteps={new Set([0, 1])} />);
    expect(screen.getByRole("button", { name: /Primeira.*\(com erro\)/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Primeira/ }).querySelector("svg.lucide-triangle-alert, svg.lucide-alert-triangle")).not.toBeNull();
    expect(screen.getAllByText(/\(com erro\)/)).toHaveLength(1);
  });

  it("sem invalidSteps nada é marcado", () => {
    render(<StepperBar steps={steps} current={0} maxReached={2} onSelect={vi.fn()} />);
    expect(screen.queryByText(/\(com erro\)/)).toBeNull();
  });
});
