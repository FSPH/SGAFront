import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

const ws = vi.hoisted(() => ({ cb: null as null | ((m: Record<string, unknown>) => void) }));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: (cb: (m: Record<string, unknown>) => void) => { ws.cb = cb; return { isConnected: true }; } }));

import TicketView from "./TicketView";

const body = (o: Record<string, unknown> = {}) => ({
  id: 5, ticket_number: "DS-019", status: "waiting", service_name: "Doação de sangue", unit_name: "Hemocentro de Sergipe", room_name: null,
  is_priority: 1, priority_name: "Gestante", createdAt: "2026-12-02T13:12:00Z",
  queue: { ahead: 2, more: 1, waiting_total: 9, current: { ticket_number: "DS-014", room_name: "Triagem 2" }, line: [{ position: 1, ticketNumber: "DS-016", mine: false }, { position: 2, ticketNumber: "DS-018", mine: false }, { position: 3, ticketNumber: "DS-019", mine: true }] },
  ...o,
});
const respond = (b: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } }));
const view = () => render(<MemoryRouter initialEntries={["/ticket/5"]}><Routes><Route path="/ticket/:ticketId" element={<TicketView />} /></Routes></MemoryRouter>);

beforeEach(() => { Object.defineProperty(navigator, "vibrate", { value: vi.fn(), configurable: true }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("TicketView (senha no celular)", () => {
  it("aguardando: cartão azul, posição, total, chamada atual, fila com 'Você' e prioridade", async () => {
    vi.stubGlobal("fetch", respond(body()));
    view();
    expect(await screen.findByText("Sua senha")).toBeInTheDocument();
    expect(screen.getByText("DS-019", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Hemocentro de Sergipe")).toBeInTheDocument();
    expect(screen.getByText("Aguardando")).toBeInTheDocument();
    expect(screen.getByText("Atendimento prioritário · Gestante")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("pessoas na sua frente")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.getByText("DS-014")).toBeInTheDocument();
    const fila = screen.getByRole("list", { name: "Fila de espera" });
    expect(within(fila).getByText("Você")).toBeInTheDocument();
    expect(within(fila).getAllByRole("listitem")[2]).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("+1 pessoa depois")).toBeInTheDocument();
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });

  it("chamada: vira 'Você está sendo chamado!', mostra a sala e vibra uma única vez", async () => {
    const f = respond(body());
    vi.stubGlobal("fetch", f);
    view();
    await screen.findByText("Sua senha");
    f.mockImplementation(async () => new Response(JSON.stringify(body({ status: "called", room_name: "Triagem 2" })), { status: 200 }));
    await act(async () => { ws.cb?.({ type: "ticket_called" }); });
    expect(await screen.findByText("Você está sendo chamado!")).toBeInTheDocument();
    expect(screen.getByText("Dirija-se ao guichê imediatamente")).toBeInTheDocument();
    expect(screen.getAllByText("Triagem 2").length).toBeGreaterThan(0);
    expect(screen.queryByRole("list", { name: "Fila de espera" })).not.toBeInTheDocument();
    expect(navigator.vibrate).toHaveBeenCalledTimes(1);
    await act(async () => { ws.cb?.({ type: "ticket_started" }); });
    await waitFor(() => expect(navigator.vibrate).toHaveBeenCalledTimes(1));
  });

  it("404 mostra 'Senha não encontrada'; falha de rede no primeiro carregamento avisa", async () => {
    vi.stubGlobal("fetch", respond({ error: "x" }, 404));
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent("Senha não encontrada.");
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede"); }));
    view();
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível carregar/);
  });

  it("falha depois de carregar mantém a senha na tela e avisa", async () => {
    const f = respond(body());
    vi.stubGlobal("fetch", f);
    view();
    await screen.findByText("Sua senha");
    f.mockImplementation(async () => { throw new Error("rede"); });
    await act(async () => { ws.cb?.({ type: "ticket_called" }); });
    expect(await screen.findByText(/Sem conexão/)).toBeInTheDocument();
    expect(screen.getByText("Sua senha")).toBeInTheDocument();
  });
});
