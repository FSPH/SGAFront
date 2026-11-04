import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Stepper } from "./Stepper";

afterEach(cleanup);

const steps = [{ id: "a", label: "Primeira" }, { id: "b", label: "Segunda" }, { id: "c", label: "Terceira" }];

describe("Stepper", () => {
  it("marca só a etapa atual com aria-current=step e informa o progresso", () => {
    render(<Stepper steps={steps} current={1} maxReached={1} onSelect={vi.fn()} />);
    const current = document.querySelectorAll("[aria-current='step']");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent("Segunda");
    expect(screen.getByText(/Etapa 2 de 3: Segunda/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /Progresso/ })).toBeInTheDocument();
  });

  it("só permite voltar às etapas já liberadas", () => {
    const onSelect = vi.fn();
    render(<Stepper steps={steps} current={1} maxReached={1} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /Primeira/ }));
    expect(onSelect).toHaveBeenCalledWith(0);
    // A terceira ainda não foi liberada e a atual não é botão.
    expect(screen.queryByRole("button", { name: /Terceira/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Segunda/ })).not.toBeInTheDocument();
  });
});
