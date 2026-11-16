import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/ticketService", () => ({ ticketService: { createTicket: vi.fn() } }));
vi.mock("@/utils/thermalTicket", async (orig) => ({
  ...(await orig<typeof import("@/utils/thermalTicket")>()),
  printThermalHTML: vi.fn(),
}));

import { ticketService } from "@/services/ticketService";
import { printThermalHTML } from "@/utils/thermalTicket";
import type { PriorityType, Service, Unit } from "@/services/adminService";
import "@/components/captacao/testFixtures";
import { WalkInTicketPanel } from "./WalkInTicketPanel";

afterEach(() => { cleanup(); vi.resetAllMocks(); localStorage.clear(); });

const units = [{ id: 1, name: "Hemocentro" }, { id: 2, name: "Norte" }] as Unit[];
const svc = (p: Partial<Service>) => ({ id: 10, name: "Doação", prefix: "D", color: "#000", sla_minutes: 10, priority_criteria: null, unit_id: 1, allow_normal: true, is_active: 1, ...p }) as Service;
const services = [svc({}), svc({ id: 11, name: "Triagem", priority_criteria: "IDOSO", allow_normal: false }), svc({ id: 12, name: "Norte só", unit_id: 2 }), svc({ id: 13, name: "Todas", unit_id: null })];
const types = [
  { code: "IDOSO", name: "Idoso", emoji: "👴", description: "" },
  { code: "GESTANTE", name: "Gestante", emoji: "🤰", description: "" },
] as PriorityType[];

const unit = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const setup = (u = units, unitName: string | null = "Hemocentro") => { const r = render(<WalkInTicketPanel units={u} services={services} priorityTypes={types} />); if (unitName) unit(unitName); return r; };
const renderWith = (svcs: Service[], types2 = types) => { render(<WalkInTicketPanel units={units} services={svcs} priorityTypes={types2} />); unit("Hemocentro"); };
const service = (name: string) => screen.getByRole("button", { name });
const serviceCards = () => within(screen.getByRole("group", { name: "Serviço" })).getAllByRole("button");
const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
const typeName = (v: string) => fireEvent.change(screen.getByLabelText(/Nome do doador/), { target: { value: v } });
const generateBtn = () => screen.getByRole("button", { name: /Gerar senha|Tentar novamente|Gerando/ });
const issued = { id: 5, ticketNumber: "D001", isPriority: false, priorityType: null, serviceName: "Doação" };
const ready = () => { setup(); typeName("Maria Souza"); fireEvent.click(service("Doação")); };

describe("WalkInTicketPanel", () => {
  it("abre sem unidade: só os cartões de unidade, sem nome, serviço nem tipo; prévia neutra", () => {
    setup(units, null);
    expect(screen.getByRole("group", { name: "Unidade" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { pressed: false }).map((b) => b.textContent)).toEqual(["Hemocentro", "Norte"]);
    expect(screen.queryByLabelText(/Nome do doador/)).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(generateBtn()).toBeDisabled();
    expect(screen.getByText("Escolha a unidade para começar.")).toBeInTheDocument();
    expect(within(screen.getByTestId("walkin-ticket")).getByText("Unidade")).toBeInTheDocument();
  });

  it("não pré-seleciona a unidade, nem com uma só nem com valor antigo no localStorage, e não grava nada", () => {
    localStorage.setItem("recepcao:unitId", "2");
    setup([units[0]], null);
    expect(screen.queryByLabelText(/Nome do doador/)).not.toBeInTheDocument();
    unit("Hemocentro");
    expect(localStorage.getItem("recepcao:unitId")).toBe("2");
    expect(screen.queryByRole("button", { name: "Hemocentro" })).not.toBeInTheDocument();
  });

  it("escolher a unidade foca o nome e filtra serviços pela unidade (incluindo os sem unidade)", async () => {
    setup(units, "Hemocentro");
    await waitFor(() => expect(screen.getByLabelText(/Nome do doador/)).toHaveFocus());
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    typeName("Maria");
    expect(serviceCards().map((o) => o.textContent)).toEqual(["Doação", "Triagem", "Todas"]);
    expect(screen.getByLabelText(/Nome do doador/)).toHaveFocus();
  });

  it("etapas aparecem em ordem: nome, serviço, tipo de atendimento", () => {
    setup();
    expect(screen.getByText("Informe o nome do doador para continuar.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    typeName("Al");
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    typeName("Maria");
    expect(screen.getByText("Escolha o serviço.")).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    fireEvent.click(service("Doação"));
    expect(radio("Normal")).toBeChecked();
    expect(screen.getByText("Tudo certo. A senha será impressa ao gerar.")).toBeInTheDocument();
  });

  it("nome voltando a ficar inválido esconde as etapas seguintes e mantém as escolhas", () => {
    setup();
    typeName("Maria");
    fireEvent.click(service("Doação"));
    typeName("Ma");
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    expect(generateBtn()).toBeDisabled();
    typeName("Maria");
    expect(service("Doação")).toHaveAttribute("aria-pressed", "true");
  });

  it("Trocar unidade volta à escolha e limpa nome, serviço e tipo", () => {
    setup();
    typeName("Maria");
    fireEvent.click(service("Doação"));
    fireEvent.click(screen.getByRole("button", { name: "Trocar unidade" }));
    expect(screen.getByRole("group", { name: "Unidade" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nome do doador/)).not.toBeInTheDocument();
    unit("Norte");
    expect(screen.getByLabelText(/Nome do doador/)).toHaveValue("");
    typeName("Maria");
    expect(serviceCards().map((o) => o.textContent)).toEqual(["Norte só", "Todas"]);
    expect(serviceCards().every((b) => b.getAttribute("aria-pressed") === "false")).toBe(true);
  });

  it("cartões de serviço usam aria-pressed e só um fica selecionado", () => {
    setup();
    typeName("Maria");
    expect(service("Doação")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(service("Doação"));
    expect(service("Doação")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(service("Todas"));
    expect(service("Doação")).toHaveAttribute("aria-pressed", "false");
    expect(service("Todas")).toHaveAttribute("aria-pressed", "true");
  });

  it("um serviço só na unidade já vem selecionado", () => {
    renderWith([svc({})]);
    typeName("Maria");
    expect(serviceCards()).toHaveLength(1);
    expect(service("Doação")).toHaveAttribute("aria-pressed", "true");
  });

  it("botão desabilitado até nome válido e serviço; avatar e check acompanham o nome", () => {
    setup();
    expect(generateBtn()).toBeDisabled();
    typeName("Al");
    expect(generateBtn()).toBeDisabled();
    expect(screen.getByText("Digite pelo menos 3 caracteres.")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Nome válido" })).not.toBeInTheDocument();
    typeName("Maria Souza");
    expect(screen.getByText("MS")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Nome válido" })).toBeInTheDocument();
    expect(generateBtn()).toBeDisabled();
    fireEvent.click(service("Doação"));
    expect(generateBtn()).toBeEnabled();
  });

  it("indicador de progresso marca Doador e Serviço concluídos", () => {
    setup();
    const steps = within(screen.getByRole("list", { name: "Progresso" }));
    expect(steps.getByText("Doador").closest("li")).toHaveAttribute("aria-current", "step");
    typeName("Maria");
    fireEvent.click(service("Doação"));
    const items = steps.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("(concluído)");
    expect(items[1]).toHaveTextContent("(concluído)");
    expect(items[2]).toHaveAttribute("aria-current", "step");
  });

  it("prévia ao vivo: nome e serviço atualizam e o número é o placeholder neutro", () => {
    setup();
    const ticket = screen.getByTestId("walkin-ticket");
    expect(ticket).toHaveAttribute("data-stage", "preview");
    expect(within(ticket).getByText("Prévia")).toBeInTheDocument();
    expect(within(ticket).getByText("---")).toBeInTheDocument();
    expect(within(ticket).getByText("Hemocentro")).toBeInTheDocument();
    typeName("Maria Souza");
    fireEvent.click(service("Doação"));
    expect(within(ticket).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(ticket).getByText("Doação")).toBeInTheDocument();
  });

  it("Enter com nome inválido mostra o erro e não emite", async () => {
    setup();
    typeName("Al");
    fireEvent.keyDown(screen.getByLabelText(/Nome do doador/), { key: "Enter" });
    expect(await screen.findByRole("alert")).toHaveTextContent("mínimo 3 caracteres");
    expect(ticketService.createTicket).not.toHaveBeenCalled();
  });

  it("Enter no nome gera e imprime: Imprimindo até Impressa, com formulário bloqueado", async () => {
    let finishPrint: (r: { success: boolean }) => void = () => {};
    vi.mocked(ticketService.createTicket).mockResolvedValue(issued);
    vi.mocked(printThermalHTML).mockReturnValue(new Promise((res) => { finishPrint = res; }));
    setup();
    typeName("  Maria Souza ");
    fireEvent.click(service("Doação"));
    expect(radio("Normal")).toBeChecked();
    fireEvent.keyDown(screen.getByLabelText(/Nome do doador/), { key: "Enter" });
    const ticket = screen.getByTestId("walkin-ticket");
    await waitFor(() => expect(ticket).toHaveAttribute("data-stage", "printing"));
    expect(ticketService.createTicket).toHaveBeenCalledWith(
      { service_id: 10, unit_id: 1, is_priority: false, priority_type: undefined, customer_name: "Maria Souza" }, "Doação",
    );
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(1));
    expect(within(ticket).getByText("Imprimindo")).toBeInTheDocument();
    expect(screen.getByText("Aguarde a impressão.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Nome do doador/)).toBeDisabled();
    expect(service("Doação")).toBeDisabled();
    await act(async () => { finishPrint({ success: true }); });
    await waitFor(() => expect(ticket).toHaveAttribute("data-stage", "printed"));
    expect(within(ticket).getByText("Impressa")).toBeInTheDocument();
    expect(within(ticket).getByText("D001")).toBeInTheDocument();
    expect(screen.getByText("Senha D001 impressa. Entregue ao doador.")).toBeInTheDocument();
    expect(screen.getByText("Para outro doador, use Nova senha.")).toBeInTheDocument();
    expect(generateBtn()).toBeDisabled();
    expect(screen.getByLabelText(/Nome do doador/)).toBeDisabled();
  });

  it("animações têm versão desligada por motion-reduce", async () => {
    vi.mocked(ticketService.createTicket).mockResolvedValue(issued);
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    ready();
    fireEvent.click(generateBtn());
    await screen.findByText(/impressa\. Entregue/);
    const card = screen.getByLabelText("Senha D001", { selector: "article" });
    expect(card.className).toContain("motion-reduce:animate-none");
    expect(card.firstElementChild?.className).toContain("motion-reduce:animate-none");
  });

  it("Imprimir de novo reenvia à impressora e Nova senha limpa o formulário", async () => {
    vi.mocked(ticketService.createTicket).mockResolvedValue(issued);
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    ready();
    fireEvent.click(generateBtn());
    await screen.findByText(/impressa\. Entregue/);
    fireEvent.click(screen.getByRole("button", { name: /Imprimir de novo/ }));
    await waitFor(() => expect(printThermalHTML).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole("button", { name: /Nova senha/ }));
    await waitFor(() => expect(screen.getByLabelText(/Nome do doador/)).toHaveValue(""));
    expect(screen.getByLabelText(/Nome do doador/)).toBeEnabled();
    expect(screen.queryByRole("group", { name: "Serviço" })).not.toBeInTheDocument();
    typeName("Outra Pessoa");
    expect(service("Doação")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("walkin-ticket")).toHaveAttribute("data-stage", "preview");
    expect(screen.getByText("---")).toBeInTheDocument();
  });

  it("falha de impressão avisa, mantém a senha e permite imprimir de novo", async () => {
    vi.mocked(ticketService.createTicket).mockResolvedValue(issued);
    vi.mocked(printThermalHTML).mockResolvedValueOnce({ success: false, error: "Sem impressora." }).mockResolvedValueOnce({ success: true });
    ready();
    fireEvent.click(generateBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem impressora. A senha D001 foi gerada");
    fireEvent.click(screen.getByRole("button", { name: /Imprimir de novo/ }));
    await screen.findByText(/impressa\. Entregue/);
  });

  it("serviço sem 'normal' exige prioridade respeitando priority_criteria", async () => {
    vi.mocked(ticketService.createTicket).mockResolvedValue({ id: 6, ticketNumber: "D002P", isPriority: true, priorityType: "IDOSO", serviceName: "Triagem" });
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    setup();
    typeName("Joao");
    fireEvent.click(service("Triagem"));
    expect(screen.queryByRole("radio", { name: "Normal" })).not.toBeInTheDocument();
    expect(radio("👴 Idoso")).toBeInTheDocument();
    expect(generateBtn()).toBeDisabled();
    fireEvent.click(radio("👴 Idoso"));
    expect(radio("👴 Idoso")).toBeChecked();
    fireEvent.click(generateBtn());
    await waitFor(() => expect(ticketService.createTicket).toHaveBeenCalledWith(
      { service_id: 11, unit_id: 1, is_priority: true, priority_type: "IDOSO", customer_name: "Joao" }, "Triagem",
    ));
    expect(await screen.findByText("Prioritário")).toBeInTheDocument();
  });

  it("serviço sem normal e sem prioridades oferecíveis avisa", () => {
    renderWith([svc({ id: 20, allow_normal: false })], []);
    typeName("Maria");
    expect(screen.getByRole("alert")).toHaveTextContent("não tem tipo de atendimento");
  });

  it("muitos serviços continuam como cartões", () => {
    const many = Array.from({ length: 7 }, (_, i) => svc({ id: 30 + i, name: `S${i}` }));
    renderWith(many);
    typeName("Maria");
    expect(serviceCards()).toHaveLength(7);
  });

  it("erro do back aparece, não mostra senha e permite tentar de novo", async () => {
    vi.mocked(ticketService.createTicket).mockRejectedValueOnce(new Error("Serviço inativo")).mockResolvedValueOnce(issued);
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    ready();
    fireEvent.click(generateBtn());
    expect(await screen.findByText("Serviço inativo")).toBeInTheDocument();
    expect(screen.getByTestId("walkin-ticket")).toHaveAttribute("data-stage", "preview");
    expect(screen.getByLabelText(/Nome do doador/)).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await screen.findByText(/impressa\. Entregue/);
    expect(ticketService.createTicket).toHaveBeenCalledTimes(2);
  });

  it("unidade sem serviços avisa depois do nome", () => {
    render(<WalkInTicketPanel units={units} services={[svc({})]} priorityTypes={types} />);
    unit("Norte");
    typeName("Maria");
    expect(screen.getByText("Nenhum serviço ativo nesta unidade.")).toBeInTheDocument();
  });
});
