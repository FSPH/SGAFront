import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/ticketService", () => ({ ticketService: { createTicket: vi.fn() } }));
vi.mock("@/utils/thermalTicket", async (orig) => ({
  ...(await orig<typeof import("@/utils/thermalTicket")>()),
  printThermalHTML: vi.fn(),
}));

import { ticketService } from "@/services/ticketService";
import { printThermalHTML } from "@/utils/thermalTicket";
import type { PriorityType, Service, Unit } from "@/services/adminService";
import { WalkInTicketPanel } from "./WalkInTicketPanel";

afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

const units = [{ id: 1, name: "Hemocentro" }, { id: 2, name: "Norte" }] as Unit[];
const svc = (p: Partial<Service>) => ({ id: 10, name: "Doação", prefix: "D", color: "#000", sla_minutes: 10, priority_criteria: null, unit_id: 1, allow_normal: true, is_active: 1, ...p }) as Service;
const services = [svc({}), svc({ id: 11, name: "Triagem", priority_criteria: "IDOSO", allow_normal: false }), svc({ id: 12, name: "Norte só", unit_id: 2 }), svc({ id: 13, name: "Todas", unit_id: null })];
const types = [
  { code: "IDOSO", name: "Idoso", emoji: "👴", description: "" },
  { code: "GESTANTE", name: "Gestante", emoji: "🤰", description: "" },
] as PriorityType[];

const setup = (u = units) => render(<WalkInTicketPanel units={u} services={services} priorityTypes={types} />);
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("WalkInTicketPanel", () => {
  it("foca o nome, filtra serviços pela unidade (incluindo os sem unidade) e salva só o id da unidade", () => {
    setup();
    expect(screen.getByLabelText(/Nome do doador/)).toHaveFocus();
    expect(screen.getByLabelText("Serviço")).toBeDisabled();
    pick("Unidade", "1");
    expect(localStorage.getItem("recepcao:unitId")).toBe("1");
    const names = Array.from(screen.getByLabelText("Serviço").querySelectorAll("option")).map((o) => o.textContent);
    expect(names).toEqual(["Selecione o serviço", "Doação", "Triagem", "Todas"]);
  });

  it("restaura a unidade salva e usa a única unidade automaticamente", () => {
    localStorage.setItem("recepcao:unitId", "2");
    setup();
    expect(screen.getByLabelText("Unidade")).toHaveValue("2");
    cleanup();
    localStorage.clear();
    setup([units[0]]);
    expect(screen.getByLabelText("Unidade")).toHaveValue("1");
  });

  it("nome obrigatório (mín. 3): mostra erro e não emite", async () => {
    localStorage.setItem("recepcao:unitId", "1");
    setup();
    pick("Serviço", "10");
    fireEvent.change(screen.getByLabelText(/Nome do doador/), { target: { value: "Al" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar senha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("mínimo 3 caracteres");
    expect(ticketService.createTicket).not.toHaveBeenCalled();
  });

  it("gera senha normal, abre o diálogo com impressão automática e limpa o nome ao fechar", async () => {
    localStorage.setItem("recepcao:unitId", "1");
    vi.mocked(ticketService.createTicket).mockResolvedValue({ id: 5, ticketNumber: "D001", isPriority: false, priorityType: null, serviceName: "Doação" });
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    setup();
    pick("Serviço", "10");
    expect(screen.getByLabelText("Tipo de atendimento")).toHaveValue("normal");
    fireEvent.change(screen.getByLabelText(/Nome do doador/), { target: { value: "  Maria Souza " } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar senha" }));
    const dialog = await screen.findByRole("dialog", { name: /Senha gerada/ });
    expect(ticketService.createTicket).toHaveBeenCalledWith(
      { service_id: 10, unit_id: 1, is_priority: false, priority_type: undefined, customer_name: "Maria Souza" }, "Doação",
    );
    expect(dialog).toHaveTextContent("Senha avulsa gerada");
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /Reimprimir/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.getByLabelText(/Nome do doador/)).toHaveValue(""));
  });

  it("serviço sem 'normal' exige prioridade respeitando priority_criteria", async () => {
    localStorage.setItem("recepcao:unitId", "1");
    vi.mocked(ticketService.createTicket).mockResolvedValue({ id: 6, ticketNumber: "D002P", isPriority: true, priorityType: "IDOSO", serviceName: "Triagem" });
    setup();
    pick("Serviço", "11");
    const opts = Array.from(screen.getByLabelText("Tipo de atendimento").querySelectorAll("option")).map((o) => o.textContent);
    expect(opts).toEqual(["Selecione", "👴 Idoso"]);
    fireEvent.change(screen.getByLabelText(/Nome do doador/), { target: { value: "Joao" } });
    expect(screen.getByRole("button", { name: "Gerar senha" })).toBeDisabled();
    pick("Tipo de atendimento", "IDOSO");
    fireEvent.click(screen.getByRole("button", { name: "Gerar senha" }));
    await waitFor(() => expect(ticketService.createTicket).toHaveBeenCalledWith(
      { service_id: 11, unit_id: 1, is_priority: true, priority_type: "IDOSO", customer_name: "Joao" }, "Triagem",
    ));
  });

  it("serviço sem normal e sem prioridades oferecíveis avisa", () => {
    localStorage.setItem("recepcao:unitId", "1");
    render(<WalkInTicketPanel units={units} services={[svc({ id: 20, allow_normal: false })]} priorityTypes={[]} />);
    pick("Serviço", "20");
    expect(screen.getByRole("alert")).toHaveTextContent("não tem tipo de atendimento");
  });

  it("erro do back aparece e não abre o diálogo", async () => {
    localStorage.setItem("recepcao:unitId", "1");
    vi.mocked(ticketService.createTicket).mockRejectedValue(new Error("Serviço inativo"));
    setup();
    pick("Serviço", "10");
    fireEvent.change(screen.getByLabelText(/Nome do doador/), { target: { value: "Maria" } });
    fireEvent.click(screen.getByRole("button", { name: "Gerar senha" }));
    expect(await screen.findByText("Serviço inativo")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("trocar de unidade limpa o serviço; unidade sem serviços avisa", () => {
    localStorage.setItem("recepcao:unitId", "1");
    render(<WalkInTicketPanel units={units} services={[svc({})]} priorityTypes={types} />);
    pick("Serviço", "10");
    pick("Unidade", "2");
    expect(screen.getByLabelText("Serviço")).toHaveValue("");
    expect(screen.getByText("Nenhum serviço ativo nesta unidade.")).toBeInTheDocument();
  });
});
