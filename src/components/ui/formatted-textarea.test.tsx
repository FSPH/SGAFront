import { describe, it, expect, afterEach, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FormattedTextarea } from "./formatted-textarea";

afterEach(cleanup);

function Host({ initial = "", allowLinks = false, onChange }: { initial?: string; allowLinks?: boolean; onChange?: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return <FormattedTextarea aria-label="Texto" value={v} allowLinks={allowLinks} onValueChange={(x) => { setV(x); onChange?.(x); }} />;
}

describe("FormattedTextarea", () => {
  it("botão Negrito envolve a seleção", () => {
    const onChange = vi.fn();
    render(<Host initial="ola mundo" onChange={onChange} />);
    const ta = screen.getByLabelText("Texto") as HTMLTextAreaElement;
    ta.focus();
    ta.setSelectionRange(4, 9);
    fireEvent.click(screen.getByRole("button", { name: "Negrito" }));
    expect(onChange).toHaveBeenLastCalledWith("ola **mundo**");
  });

  it("botão Link só aparece quando permitido", () => {
    const { rerender } = render(<Host />);
    expect(screen.queryByRole("button", { name: "Link" })).not.toBeInTheDocument();
    rerender(<Host allowLinks />);
    expect(screen.getByRole("button", { name: "Link" })).toBeInTheDocument();
  });

  it("Prévia mostra o texto formatado (sem HTML cru) e desativa a barra; Editar volta", () => {
    render(<Host initial={"**forte** <b>x</b>"} />);
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    const region = screen.getByRole("region", { name: "Prévia do texto formatado" });
    expect(region.querySelector("strong")?.textContent).toBe("forte");
    expect(region.querySelector("b")).toBeNull();
    expect(screen.getByRole("button", { name: "Negrito" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Texto")).toHaveValue("**forte** <b>x</b>");
  });
});
