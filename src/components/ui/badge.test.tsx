import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "./badge";

describe("Badge", () => {
  it("aplica as variantes semânticas success e warning", () => {
    render(<><Badge variant="success">ok</Badge><Badge variant="warning">atenção</Badge></>);
    expect(screen.getByText("ok")).toHaveClass("text-success");
    expect(screen.getByText("atenção")).toHaveClass("text-warning");
  });
});
