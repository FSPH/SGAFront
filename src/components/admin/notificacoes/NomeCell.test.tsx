import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NomeCell } from "./NomeCell";

afterEach(cleanup);

describe("NomeCell", () => {
  it("mostra o nome, ou 'Sem nome' quando não há", () => {
    const { rerender } = render(<NomeCell nome="Ana Souza" label="ana@x.org" onSave={vi.fn()} />);
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    rerender(<NomeCell nome={null} label="ana@x.org" onSave={vi.fn()} />);
    expect(screen.getByText("Sem nome")).toBeInTheDocument();
  });

  it("edita no lugar: Enter salva o texto aparado e fecha a edição", async () => {
    const onSave = vi.fn(async () => {});
    render(<NomeCell nome="Ana" label="ana@x.org" onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar nome: ana@x.org" }));
    const input = screen.getByLabelText("Nome: ana@x.org");
    expect(input).toHaveValue("Ana");
    fireEvent.change(input, { target: { value: "  Ana Souza " } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onSave).toHaveBeenCalledWith("Ana Souza"));
    await waitFor(() => expect(screen.queryByLabelText("Nome: ana@x.org")).not.toBeInTheDocument());
  });

  it("Escape cancela sem salvar; falha ao salvar mantém a edição aberta", async () => {
    const onSave = vi.fn(async () => { throw new Error("x"); });
    render(<NomeCell nome="Ana" label="ana@x.org" onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar nome: ana@x.org" }));
    fireEvent.keyDown(screen.getByLabelText("Nome: ana@x.org"), { key: "Escape" });
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Nome: ana@x.org")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar nome: ana@x.org" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar nome: ana@x.org" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText("Nome: ana@x.org")).toBeInTheDocument();
  });
});
