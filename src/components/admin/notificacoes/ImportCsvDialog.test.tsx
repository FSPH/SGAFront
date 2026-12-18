import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesInternasService", () => ({
  notificacoesInternasService: { importCsv: vi.fn() },
}));

import { notificacoesInternasService as svc } from "@/services/notificacoesInternasService";
import { ImportCsvDialog } from "./ImportCsvDialog";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const result = (modo: "previa" | "confirmar") => ({
  modo, accepted: 2, duplicates: { lines: [3], alreadyRegistered: 1 },
  rejected: [{ line: 4, reason: "INVALID_EMAIL" as const }], totalLines: 5, gravado: modo === "confirmar",
});

describe("ImportCsvDialog", () => {
  it("só confirma depois da prévia; mostra linha e motivo em português", async () => {
    vi.mocked(svc.importCsv).mockImplementation(async (_c, modo) => result(modo));
    const onImported = vi.fn();
    render(<ImportCsvDialog open onOpenChange={() => undefined} onImported={onImported} />);
    const confirm = screen.getByRole("button", { name: /Confirmar importação/ });
    expect(confirm).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Conteúdo do CSV"), { target: { value: "a@b.com\nc@d.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await screen.findByTestId("csv-preview");
    expect(svc.importCsv).toHaveBeenLastCalledWith("a@b.com\nc@d.com", "previa");
    expect(screen.getByText("Linha 4: E-mail inválido")).toBeInTheDocument();
    expect(screen.getByText(/2 e-mail\(s\) novo\(s\) aceito\(s\)/)).toBeInTheDocument();
    expect(confirm).toBeEnabled();

    fireEvent.click(confirm);
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(2));
    expect(svc.importCsv).toHaveBeenLastCalledWith("a@b.com\nc@d.com", "confirmar");
  });

  it("editar o texto invalida a prévia", async () => {
    vi.mocked(svc.importCsv).mockResolvedValue(result("previa"));
    render(<ImportCsvDialog open onOpenChange={() => undefined} onImported={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Conteúdo do CSV"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await screen.findByTestId("csv-preview");
    fireEvent.change(screen.getByLabelText("Conteúdo do CSV"), { target: { value: "x@y.com" } });
    expect(screen.queryByTestId("csv-preview")).toBeNull();
    expect(screen.getByRole("button", { name: /Confirmar importação/ })).toBeDisabled();
  });
});
