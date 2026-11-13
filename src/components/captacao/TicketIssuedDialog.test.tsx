import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/utils/thermalTicket", async (orig) => ({
  ...(await orig<typeof import("@/utils/thermalTicket")>()),
  printThermalHTML: vi.fn(),
}));

import { printThermalHTML } from "@/utils/thermalTicket";
import { TicketIssuedDialog } from "./TicketIssuedDialog";

afterEach(() => { cleanup(); vi.resetAllMocks(); });

const ticket = { id: 31, ticketNumber: "D007P", isPriority: true, priorityType: "scheduled", serviceName: "Doação de sangue" };

describe("TicketIssuedDialog", () => {
  it("mostra código grande, selo agendado, doador e serviço", () => {
    render(<TicketIssuedDialog ticket={ticket} donorName="Maria Souza" onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: /Senha gerada/ })).toBeInTheDocument();
    expect(screen.getByLabelText("Senha D007P")).toHaveTextContent("D007P");
    expect(screen.getByText("Agendado · Prioritário")).toBeInTheDocument();
    expect(screen.getByText("Maria Souza")).toBeInTheDocument();
    expect(screen.getByText("Doação de sangue")).toBeInTheDocument();
  });

  it("fechado sem senha; selo comum para prioridade que não é agendado", () => {
    const { rerender } = render(<TicketIssuedDialog ticket={null} donorName={null} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<TicketIssuedDialog ticket={{ ...ticket, priorityType: "IDOSO" }} donorName={null} onClose={() => {}} />);
    expect(screen.getByText("Prioritário")).toBeInTheDocument();
  });

  it("Imprimir chama o util com o HTML da senha e Fechar chama onClose", async () => {
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    const onClose = vi.fn();
    render(<TicketIssuedDialog ticket={ticket} donorName="Maria Souza" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /Imprimir/ }));
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(1));
    const html = vi.mocked(printThermalHTML).mock.calls[0][0];
    expect(html).toContain("D007P");
    expect(html).toContain("Maria Souza");
    expect(html).toContain("<svg");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("mostra erro quando a impressão falha", async () => {
    vi.mocked(printThermalHTML).mockResolvedValue({ success: false, error: "Sem impressora" });
    render(<TicketIssuedDialog ticket={ticket} donorName={null} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Imprimir/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem impressora");
  });

  it("texto padrão do check-in e botão Imprimir sem autoPrint (não imprime sozinho)", () => {
    render(<TicketIssuedDialog ticket={ticket} donorName={null} onClose={() => {}} />);
    expect(screen.getByText("Check-in feito. Entregue esta senha ao doador.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Imprimir/ })).toBeInTheDocument();
    expect(printThermalHTML).not.toHaveBeenCalled();
  });

  it("autoPrint imprime uma única vez por senha, troca o botão para Reimprimir e aceita descrição própria", async () => {
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    const { rerender } = render(<TicketIssuedDialog ticket={ticket} donorName="Maria" onClose={() => {}} autoPrint description="Senha avulsa gerada." />);
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Senha avulsa gerada.")).toBeInTheDocument();
    rerender(<TicketIssuedDialog ticket={{ ...ticket }} donorName="Maria" onClose={() => {}} autoPrint description="Senha avulsa gerada." />);
    const again = await screen.findByRole("button", { name: /Reimprimir/ });
    expect(printThermalHTML).toHaveBeenCalledTimes(1);
    fireEvent.click(again);
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(2));
    rerender(<TicketIssuedDialog ticket={{ ...ticket, id: 99, ticketNumber: "D008" }} donorName="Maria" onClose={() => {}} autoPrint />);
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(3));
  });

  it("falha na impressão automática fica visível", async () => {
    vi.mocked(printThermalHTML).mockResolvedValue({ success: false, error: "Sem papel" });
    render(<TicketIssuedDialog ticket={ticket} donorName={null} onClose={() => {}} autoPrint />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem papel");
  });
});
