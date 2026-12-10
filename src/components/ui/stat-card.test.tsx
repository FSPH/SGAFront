import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatCard } from "./stat-card";
import { StatusDot } from "./status-dot";
import { Section } from "./section";

describe("StatCard / StatusDot / Section", () => {
  it("StatCard marca a variante de alerta", () => {
    const { container } = render(<><StatCard label="Maior espera" value="34 min" note="DS-012" alert /><StatCard label="Outro" value={1} /></>);
    const cards = container.querySelectorAll("[data-slot=stat-card]");
    expect(cards[0]).toHaveAttribute("data-alert", "true");
    expect(cards[1]).not.toHaveAttribute("data-alert");
    expect(screen.getByText("DS-012")).toBeInTheDocument();
  });

  it("StatusDot expõe o tom e é decorativo", () => {
    const { container } = render(<StatusDot tone="acima" />);
    expect(container.firstChild).toHaveAttribute("data-tone", "acima");
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
  });

  it("Section renderiza título, conteúdo à direita e filhos", () => {
    render(<Section title="Salas" aside={<span>9 abertas</span>}><p>conteúdo</p></Section>);
    expect(screen.getByRole("heading", { name: "Salas" })).toBeInTheDocument();
    expect(screen.getByText("9 abertas")).toBeInTheDocument();
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
  });
});
