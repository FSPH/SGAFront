import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PriorityBadge } from "./PriorityBadge";

describe("PriorityBadge", () => {
  it("mostra emoji e nome do tipo", () => {
    render(<PriorityBadge ticket={{ is_priority: 1, priority_type: "idoso", priority_name: "Idoso", priority_emoji: "👵" }} />);
    expect(screen.getByTestId("priority-badge")).toHaveTextContent("👵");
    expect(screen.getByText("Idoso")).toBeInTheDocument();
  });

  it("agendado vira 'Agendado · Prioritário'", () => {
    render(<PriorityBadge ticket={{ is_priority: 1, priority_type: "scheduled", priority_name: "Agendado" }} />);
    expect(screen.getByText("Agendado · Prioritário")).toBeInTheDocument();
  });

  it("prioritária sem nome cai em 'Prioritário'", () => {
    render(<PriorityBadge ticket={{ is_priority: 1 }} size="lg" />);
    expect(screen.getByText("Prioritário")).toBeInTheDocument();
  });

  it("senha normal não renderiza selo", () => {
    const { container } = render(<PriorityBadge ticket={{ is_priority: 0, priority_name: "Idoso" }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
