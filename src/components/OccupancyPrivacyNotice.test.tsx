import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { OccupancyPrivacyNotice, OCCUPANCY_PRIVACY_TEXT } from "./OccupancyPrivacyNotice";

describe("OccupancyPrivacyNotice", () => {
  it("exibe o texto de transparência visível (sem depender de tooltip)", () => {
    render(<OccupancyPrivacyNotice />);
    expect(screen.getByTestId("occupancy-privacy-notice")).toHaveTextContent(OCCUPANCY_PRIVACY_TEXT);
    expect(OCCUPANCY_PRIVACY_TEXT).toContain("tempos dos seus atendimentos ficam registrados");
    expect(OCCUPANCY_PRIVACY_TEXT).not.toContain("Nada é gravado");
  });
});
