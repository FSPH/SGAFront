import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CampanhaIndicators } from "./CampanhaIndicators";
import { makeCampanha } from "./testFixtures";

describe("CampanhaIndicators", () => {
  it("valor sem dados mostra o traço visual e o texto acessível", () => {
    render(<CampanhaIndicators campanha={makeCampanha({ startsOn: "2099-01-01", endsOn: "2099-02-01", indicators: { ...makeCampanha().indicators, attended: 0, scheduled: 0, noShow: 0, cancelled: 0 } })} onRefresh={vi.fn()} refreshing={false} />);
    expect(screen.getAllByText("sem dados suficientes").length).toBeGreaterThan(0);
    expect(screen.getAllByText("sem dados suficientes")[0]).toHaveClass("sr-only");
  });
});
