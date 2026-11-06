import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Comprovante } from "./Comprovante";
import { manageLink } from "./agendarLogic";
import { makeAppointment, makeBooking, TOKEN } from "./testFixtures";

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

const renderIt = (b = makeBooking()) => render(<MemoryRouter><Comprovante response={b} /></MemoryRouter>);

describe("Comprovante", () => {
  it("BOOKED: mostra o comprovante, o código uma vez, o QR e o aviso para guardar", () => {
    renderIt();
    expect(screen.getByRole("heading", { name: "Agendamento realizado" })).toBeInTheDocument();
    expect(screen.getByTestId("manage-token")).toHaveTextContent(TOKEN);
    expect(screen.getByRole("img", { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByText(/mostrado só uma vez/)).toBeInTheDocument();
    expect(screen.getByText(/somente o atendimento da unidade poderá cancelar/)).toBeInTheDocument();
    expect(screen.getByText(/20 de novembro de 2026 às 10:00/)).toBeInTheDocument();
  });

  it("o link de consulta leva o token no fragmento (#), nunca em query", () => {
    const link = manageLink(TOKEN);
    expect(link).toContain(`#/agendar/agendamento/${TOKEN}`);
    expect(link.split("#")[0]).not.toContain(TOKEN);
    expect(link).not.toContain("?");
  });

  it("CHECK_EMAIL pendente: pede para verificar o e-mail, sem código", () => {
    renderIt(makeBooking({
      appointment: makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true, confirmExpiresAt: "2026-11-12T12:30:00.000Z" }),
      nextStep: "CHECK_EMAIL", emailStatus: "PENDING", manageToken: undefined,
    }));
    expect(screen.getByRole("heading", { name: "Verifique seu e-mail" })).toBeInTheDocument();
    expect(screen.getByText(/só será garantido depois que você clicar/)).toBeInTheDocument();
    expect(screen.queryByTestId("manage-token")).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /QR code/ })).not.toBeInTheDocument();
  });

  it("modo sem confirmação com e-mail: código + instruções por e-mail; SKIPPED avisa que o e-mail não saiu", () => {
    renderIt(makeBooking({ nextStep: "CHECK_EMAIL", emailStatus: "PENDING" }));
    expect(screen.getByText(/Enviamos as instruções para o seu e-mail/)).toBeInTheDocument();
    expect(screen.queryByText(/somente o atendimento/)).not.toBeInTheDocument();
    cleanup();
    renderIt(makeBooking({ nextStep: "CHECK_EMAIL", emailStatus: "SKIPPED" }));
    expect(screen.getByText(/Não conseguimos enviar o e-mail/)).toBeInTheDocument();
  });

  it("copia o código e o link; imprime; baixa o comprovante", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    renderIt();
    fireEvent.click(screen.getByRole("button", { name: /Copiar código/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(TOKEN));
    fireEvent.click(screen.getByRole("button", { name: /Copiar link/ }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(manageLink(TOKEN)));
    fireEvent.click(screen.getByRole("button", { name: /Imprimir/ }));
    expect(print).toHaveBeenCalled();

    const createObjectURL = vi.fn(() => "blob:x");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: /Baixar comprovante/ }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it("nunca grava o token em storage", () => {
    renderIt();
    expect(JSON.stringify({ ...localStorage })).not.toContain(TOKEN);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(TOKEN);
  });
});
