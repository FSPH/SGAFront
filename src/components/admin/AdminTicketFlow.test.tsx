import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({
  adminService: { getActiveTickets: vi.fn(), moveTicketStep: vi.fn() },
}));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: vi.fn() }));

import { useWebSocket } from "@/hooks/useWebSocket";
import { adminService } from "@/services/adminService";
import { ApiError } from "@/lib/apiClient";
import { AdminTicketFlow } from "./AdminTicketFlow";
import { SORT_LABELS } from "./ticketFlowLogic";

const getActive = vi.mocked(adminService.getActiveTickets);
const move = vi.mocked(adminService.moveTicketStep);

const base = {
  service_name: "Consulta", room_name: "Sala 1", operator_name: "Ana", workflow_name: "Fluxo", current_step_name: "Triagem",
  is_priority: 0, priority_type: null, prev_step: { step: 1, name: "Recepção" }, next_step: { step: 3, name: "Consulta" },
};
const tickets = [
  { ...base, id: 1, ticket_number: "A001", status: "waiting", current_step: 2 },
  { ...base, id: 2, ticket_number: "A002", status: "in_service", current_step: 1, prev_step: null },
  { ...base, id: 3, ticket_number: "A003", status: "waiting", current_step: 3, next_step: null },
];

/** Handler mais recente registrado em useWebSocket (reflete o closure do último render). */
const wsHandler = () => {
  const calls = vi.mocked(useWebSocket).mock.calls;
  return calls[calls.length - 1][0] as (m: { type: string }) => void;
};

beforeEach(() => { window.localStorage.clear(); getActive.mockResolvedValue(tickets as never); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AdminTicketFlow", () => {
  it("pede unidade quando 'todas' e não busca", () => {
    render(<AdminTicketFlow selectedUnit={undefined} />);
    expect(screen.getByText("Selecione uma unidade")).toBeInTheDocument();
    expect(getActive).not.toHaveBeenCalled();
  });

  it("mostra estado vazio e erro com retry", async () => {
    getActive.mockResolvedValueOnce([]);
    render(<AdminTicketFlow selectedUnit={1} />);
    expect(await screen.findByText("Nenhuma senha ativa")).toBeInTheDocument();
    cleanup();
    getActive.mockRejectedValueOnce(new Error("x"));
    render(<AdminTicketFlow selectedUnit={1} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível carregar/);
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("A001")).toBeInTheDocument();
  });

  it("desabilita Voltar/Pular nos limites do fluxo", async () => {
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    expect(screen.getByRole("button", { name: "Voltar senha A001" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Voltar senha A002/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Pular senha A003/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pular senha A003 (indisponível: Já está na última etapa do fluxo)" })).toBeInTheDocument();
  });

  it("confirmar envia o motivo escolhido do catálogo (sem texto livre) e oferece desfazer", async () => {
    move.mockResolvedValue({ success: true, ticket_id: 1, from_step: 2, to_step: 3, to_step_name: "Consulta", from_status: "waiting" } as never);
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    fireEvent.click(screen.getByRole("button", { name: "Pular senha A001" }));
    expect(screen.getByRole("heading", { name: /Pular A001 para Consulta\?/ })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Motivo/ })).not.toBeInTheDocument();
    const options = within(screen.getByLabelText(/Motivo/)).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Ajuste de fluxo pela coordenação", "Etapa feita fora do sistema", "Senha na etapa errada"]);
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Senha na etapa errada" } });
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    await waitFor(() => expect(move).toHaveBeenCalledWith(1, "forward", 2, "Senha na etapa errada"));
    expect(await screen.findByText(/A001 movida de Triagem para Consulta/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
  });

  it("Desfazer devolve a senha para a etapa de origem com o motivo de desfazer", async () => {
    move.mockResolvedValue({ success: true, ticket_id: 1, from_step: 2, to_step: 3, to_step_name: "Consulta", from_status: "waiting" } as never);
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    fireEvent.click(screen.getByRole("button", { name: "Pular senha A001" }));
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(move).toHaveBeenLastCalledWith(1, "back", 3, "Desfazer movimentação"));
    expect(screen.queryByRole("button", { name: "Desfazer" })).not.toBeInTheDocument();
  });

  it("senha em atendimento é movida sem desfazer (a situação mudaria) e avisa por alerta", async () => {
    move.mockResolvedValue({ success: true, ticket_id: 2, from_step: 1, to_step: 2, to_step_name: "Triagem", from_status: "in_service" } as never);
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A002");
    fireEvent.click(screen.getByRole("button", { name: "Pular senha A002" }));
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    expect(await screen.findByText("Senha movida")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desfazer" })).not.toBeInTheDocument();
  });

  it("avisa que o operador perde a senha quando em atendimento", async () => {
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A002");
    fireEvent.click(screen.getByRole("button", { name: "Pular senha A002" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Ana \(Sala 1\) perderá esta senha/);
  });

  const openForward = async (name = "Pular senha A001") => {
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    fireEvent.click(screen.getByRole("button", { name }));
  };
  const fillReason = (v: string) => fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: v } });
  const REASON = "Etapa feita fora do sistema";

  it("422 TARGET_STEP_UNREACHABLE: mantém o diálogo aberto com a mensagem, sem refetch", async () => {
    move.mockRejectedValue(new ApiError("x", 422, "TARGET_STEP_UNREACHABLE"));
    await openForward();
    fillReason(REASON);
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    expect(await screen.findByText(/Não há sala\/operador disponível/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mover senha" })).toBeEnabled();
    expect(getActive).toHaveBeenCalledTimes(1);
  });

  it("INVALID_TICKET_STATUS: fecha o diálogo, avisa e refaz a busca", async () => {
    move.mockRejectedValue(new ApiError("x", 409, "INVALID_TICKET_STATUS"));
    await openForward();
    fillReason(REASON);
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    expect(await screen.findByText(/mudou de situação/)).toBeInTheDocument();
    await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
    expect(screen.queryByLabelText(/Motivo/)).not.toBeInTheDocument();
  });

  it("erro não-ApiError: mensagem genérica no diálogo, sem refetch", async () => {
    move.mockRejectedValue(new Error("rede"));
    await openForward();
    fillReason(REASON);
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    expect(await screen.findByText("Não foi possível mover a senha. Tente novamente.")).toBeInTheDocument();
    expect(getActive).toHaveBeenCalledTimes(1);
  });

  it("duplo clique em Confirmar envia uma única movimentação", async () => {
    let resolve!: (v: never) => void;
    move.mockReturnValue(new Promise((r) => { resolve = r as never; }));
    await openForward();
    fillReason(REASON);
    const btn = screen.getByRole("button", { name: "Mover senha" });
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(move).toHaveBeenCalledTimes(1);
    resolve({ success: true, to_step: 3, to_step_name: null } as never);
    expect(await screen.findByText("Senha movida")).toBeInTheDocument();
  });

  it("envia a etapa e o id da linha clicada (não de outra senha)", async () => {
    move.mockResolvedValue({ success: true, ticket_id: 3, from_step: 3, to_step: 2, to_step_name: null } as never);
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A003");
    fireEvent.click(screen.getByRole("button", { name: "Voltar senha A003" }));
    fillReason(REASON);
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    await waitFor(() => expect(move).toHaveBeenCalledWith(3, "back", 3, REASON));
  });

  it("Cancelar fecha o diálogo sem mover", async () => {
    await openForward();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByLabelText(/Motivo/)).not.toBeInTheDocument());
    expect(move).not.toHaveBeenCalled();
  });

  it("não mostra aviso de operador para senha aguardando", async () => {
    await openForward();
    expect(screen.queryByText(/perderá esta senha/)).not.toBeInTheDocument();
  });

  it("refetch silencioso que falha mantém a lista atual (sem tela de erro)", async () => {
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    getActive.mockRejectedValueOnce(new Error("x"));
    wsHandler()({ type: "ticket_next_step" } as never);
    await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
    expect(screen.getByText("A001")).toBeInTheDocument();
    expect(screen.queryByText(/Não foi possível carregar/)).not.toBeInTheDocument();
  });

  describe("WebSocket", () => {
    it.each(["ticket_created", "ticket_called", "ticket_started", "ticket_finished", "ticket_next_step"])("%s refaz a busca", async (type) => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      wsHandler()({ type } as never);
      await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
      expect(getActive).toHaveBeenLastCalledWith(1);
    });

    it("evento não relacionado não refaz a busca; sem unidade selecionada também não", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      wsHandler()({ type: "settings_updated" } as never);
      expect(getActive).toHaveBeenCalledTimes(1);
      cleanup();
      getActive.mockClear();
      render(<AdminTicketFlow selectedUnit={undefined} />);
      wsHandler()({ type: "ticket_next_step" } as never);
      expect(getActive).not.toHaveBeenCalled();
    });
  });

  describe("troca de unidade", () => {
    it("descarta resposta atrasada da unidade antiga", async () => {
      let resolveOld!: (v: never) => void;
      getActive.mockReset();
      getActive.mockImplementationOnce(() => new Promise((r) => { resolveOld = r as never; }));
      getActive.mockResolvedValueOnce([{ ...tickets[0], id: 9, ticket_number: "B900" }] as never);
      const { rerender } = render(<AdminTicketFlow selectedUnit={1} />);
      rerender(<AdminTicketFlow selectedUnit={2} />);
      expect(await screen.findByText("B900")).toBeInTheDocument();
      resolveOld([{ ...tickets[0], ticket_number: "VELHA" }] as never);
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByText("VELHA")).not.toBeInTheDocument();
      expect(screen.getByText("B900")).toBeInTheDocument();
    });

    it("descarta ERRO atrasado da unidade antiga (não derruba a lista nova)", async () => {
      let rejectOld!: (e: unknown) => void;
      getActive.mockReset();
      getActive.mockImplementationOnce(() => new Promise((_, rej) => { rejectOld = rej; }));
      getActive.mockResolvedValueOnce([{ ...tickets[0], ticket_number: "NOVA" }] as never);
      const { rerender } = render(<AdminTicketFlow selectedUnit={1} />);
      rerender(<AdminTicketFlow selectedUnit={2} />);
      expect(await screen.findByText("NOVA")).toBeInTheDocument();
      rejectOld(new Error("x"));
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByText(/Não foi possível carregar/)).not.toBeInTheDocument();
      expect(screen.getByText("NOVA")).toBeInTheDocument();
    });

    it("voltar para 'todas' não busca e mostra o pedido de unidade", async () => {
      const { rerender } = render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      getActive.mockClear();
      rerender(<AdminTicketFlow selectedUnit={undefined} />);
      expect(screen.getByText("Selecione uma unidade")).toBeInTheDocument();
      expect(getActive).not.toHaveBeenCalled();
    });
  });

  it("STALE_STEP: mensagem amigável e refetch", async () => {
    move.mockRejectedValue(new ApiError("stale", 409, "STALE_STEP"));
    render(<AdminTicketFlow selectedUnit={1} />);
    await screen.findByText("A001");
    fireEvent.click(screen.getByRole("button", { name: "Voltar senha A001" }));
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: REASON } });
    fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
    expect(await screen.findByText(/já mudou de etapa/)).toBeInTheDocument();
    await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
  });

  describe("visual em colunas e busca", () => {
    const searchBox = () => screen.getByRole("textbox", { name: /Buscar senha/ });

    it("agrupa em colunas por etapa com cards e mostra o destino nos botões", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      expect(screen.getByRole("region", { name: /^Etapa 1/ })).toBeInTheDocument();
      const triagem = screen.getByRole("region", { name: "Etapa 2 Triagem" });
      expect(triagem).toHaveTextContent("A001");
      expect(triagem).toHaveTextContent("Recepção");
      expect(triagem).toHaveTextContent("Consulta");
      expect(screen.getByRole("list", { name: "Resumo por situação" })).toHaveTextContent("Aguardando");
    });

    it("filtra instantaneamente, mostra 'N de M' e destaca o termo", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "002" } });
      expect(screen.queryByText("A001")).not.toBeInTheDocument();
      expect(screen.getByText("1 de 3 senhas")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Voltar senha A002 (indisponível: Já está na primeira etapa do fluxo)" })).toBeInTheDocument();
      expect(document.querySelector("mark")).toBeTruthy();
    });

    it("busca por serviço, sala e operador", async () => {
      const mixed = [
        { ...tickets[0], service_name: "Radiologia", room_name: "Sala Azul", operator_name: "Carlos" },
        { ...tickets[1], service_name: "Pediatria", room_name: "Sala Verde", operator_name: "Marta" },
      ];
      getActive.mockResolvedValue(mixed as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "pediatria" } });
      expect(screen.getByText("1 de 2 senhas")).toBeInTheDocument();
      fireEvent.change(searchBox(), { target: { value: "azul" } });
      expect(screen.queryByText("A002")).not.toBeInTheDocument();
      fireEvent.change(searchBox(), { target: { value: "marta" } });
      expect(screen.queryByText("A001")).not.toBeInTheDocument();
    });

    it("sem resultado mostra estado vazio e 'Limpar busca' restaura a lista", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "zzz" } });
      expect(screen.getByText("Nenhuma senha encontrada")).toBeInTheDocument();
      expect(screen.getByText("0 de 3 senhas")).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole("button", { name: "Limpar busca" })[0]);
      expect(await screen.findByText("A001")).toBeInTheDocument();
      expect(searchBox()).toHaveValue("");
    });

    it("botão X e Escape limpam a busca", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "a3" } });
      fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
      expect(searchBox()).toHaveValue("");
      fireEvent.change(searchBox(), { target: { value: "a3" } });
      fireEvent.keyDown(searchBox(), { key: "Escape" });
      expect(searchBox()).toHaveValue("");
    });

    it("atalho '/' foca a busca, exceto ao digitar em outro campo", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.keyDown(document.body, { key: "/" });
      expect(searchBox()).toHaveFocus();
      (searchBox() as HTMLInputElement).blur();
      const other = document.createElement("input");
      document.body.appendChild(other);
      other.focus();
      fireEvent.keyDown(other, { key: "/" });
      expect(searchBox()).not.toHaveFocus();
      other.remove();
    });

    it("a busca persiste após refetch por WebSocket", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "a3" } });
      wsHandler()({ type: "ticket_created" } as never);
      await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
      expect(searchBox()).toHaveValue("a3");
      expect(screen.getByText("1 de 3 senhas")).toBeInTheDocument();
      expect(screen.queryByText("A001")).not.toBeInTheDocument();
    });

    it("ação a partir de resultado filtrado move a senha certa", async () => {
      move.mockResolvedValue({ success: true, ticket_id: 3, from_step: 3, to_step: 2, to_step_name: null } as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      fireEvent.change(searchBox(), { target: { value: "3" } });
      fireEvent.click(screen.getByRole("button", { name: "Voltar senha A003" }));
      fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: REASON } });
      fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
      await waitFor(() => expect(move).toHaveBeenCalledWith(3, "back", 3, REASON));
    });
  });

  describe("muitas senhas", () => {
    const many = (n: number, over: Record<string, unknown> = {}) =>
      Array.from({ length: n }, (_, i) => ({
        ...base, id: 100 + i, ticket_number: `M${String(i + 1).padStart(3, "0")}`, status: "waiting", current_step: 2, workflow_id: 1,
        created_at: new Date(Date.UTC(2025, 0, 1, 0, i)).toISOString(), ...over,
      }));
    const col = () => screen.getByRole("region", { name: "Etapa 2 Triagem" });
    const cardCount = () => col().querySelectorAll("li").length;

    it("renderiza só o limite por coluna, contador mostra o total e 'Mostrar mais/menos' funcionam", async () => {
      getActive.mockResolvedValue(many(200) as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("M001");
      expect(cardCount()).toBe(15);
      expect(col()).toHaveTextContent("200");
      expect(screen.getByRole("region", { name: "Senhas da etapa 2 Triagem" })).toHaveAttribute("tabindex", "0");
      fireEvent.click(screen.getByRole("button", { name: "Mostrar mais (185 restantes)" }));
      expect(cardCount()).toBe(30);
      fireEvent.click(screen.getByRole("button", { name: "Mostrar menos" }));
      expect(cardCount()).toBe(15);
    });

    it("a expansão sobrevive ao refetch por WS", async () => {
      getActive.mockResolvedValue(many(40) as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("M001");
      fireEvent.click(screen.getByRole("button", { name: /Mostrar mais/ }));
      expect(cardCount()).toBe(30);
      wsHandler()({ type: "ticket_created" } as never);
      await waitFor(() => expect(getActive).toHaveBeenCalledTimes(2));
      expect(cardCount()).toBe(30);
    });

    it("a expansão reseta ao trocar de unidade", async () => {
      getActive.mockResolvedValue(many(40) as never);
      const { rerender } = render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("M001");
      fireEvent.click(screen.getByRole("button", { name: /Mostrar mais/ }));
      rerender(<AdminTicketFlow selectedUnit={2} />);
      await waitFor(() => expect(getActive).toHaveBeenCalledWith(2));
      await screen.findByText("M001");
      expect(cardCount()).toBe(15);
    });

    it("com busca ativa mostra todas as que casaram, sem botão", async () => {
      getActive.mockResolvedValue(many(200) as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("M001");
      fireEvent.change(screen.getByRole("textbox", { name: /Buscar senha/ }), { target: { value: "M" } });
      expect(cardCount()).toBe(200);
      expect(screen.queryByRole("button", { name: /Mostrar mais/ })).not.toBeInTheDocument();
    });

    it("mais antiga primeiro por padrão; ordenar por mais recente inverte", async () => {
      getActive.mockResolvedValue(many(5) as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("M001");
      expect(col().querySelectorAll("li")[0]).toHaveTextContent("M001");
      // Radix Select no jsdom: faltam APIs de ponteiro/scroll que o menu usa ao abrir.
      Element.prototype.hasPointerCapture ??= () => false;
      Element.prototype.releasePointerCapture ??= () => {};
      Element.prototype.scrollIntoView ??= () => {};
      fireEvent.keyDown(screen.getByRole("combobox", { name: "Ordenar" }), { key: "Enter" });
      fireEvent.click(screen.getByRole("option", { name: SORT_LABELS.newest }));
      expect(col().querySelectorAll("li")[0]).toHaveTextContent("M005");
    });

    it("destaca em âmbar/vermelho senhas aguardando acima do limiar", async () => {
      const nowMs = Date.now();
      getActive.mockResolvedValue([
        { ...base, id: 1, ticket_number: "N1", status: "waiting", current_step: 2, created_at: new Date(nowMs - 10 * 60000).toISOString() },
        { ...base, id: 2, ticket_number: "N2", status: "waiting", current_step: 2, created_at: new Date(nowMs - 45 * 60000).toISOString() },
        { ...base, id: 3, ticket_number: "N3", status: "waiting", current_step: 2, created_at: new Date(nowMs - 90 * 60000).toISOString() },
      ] as never);
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("N1");
      expect([...col().querySelectorAll("[data-wait]")].map((e) => e.getAttribute("data-wait"))).toEqual(["critical", "warn", "normal"]); // mais antiga primeiro
    });

    it("arrastar e soltar: etapa vizinha abre a confirmação; etapa distante avisa; soltar na própria etapa não faz nada", async () => {
      render(<AdminTicketFlow selectedUnit={1} />);
      await screen.findByText("A001");
      const card = screen.getByRole("listitem", { name: /Senha A001/ });
      // A001 está na etapa 2 (prev 1, next 3): soltar na etapa 3 = Pular
      fireEvent.dragStart(card);
      fireEvent.dragOver(screen.getByRole("region", { name: /^Etapa 3/ }));
      fireEvent.drop(screen.getByRole("region", { name: /^Etapa 3/ }));
      expect(screen.getByRole("heading", { name: /Pular A001 para Consulta\?/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
      // A003 está na etapa 3 (anterior = etapa 1): soltar na etapa 2 não é vizinha, avisa
      fireEvent.dragStart(screen.getByRole("listitem", { name: /Senha A003/ }));
      fireEvent.dragOver(screen.getByRole("region", { name: /^Etapa 2/ }));
      fireEvent.drop(screen.getByRole("region", { name: /^Etapa 2/ }));
      expect(await screen.findByText("Mova uma etapa por vez")).toBeInTheDocument();
      expect(move).not.toHaveBeenCalled();
    });

    describe("visualização em lista", () => {
      const viewBtn = (n: string) => screen.getByRole("button", { name: `Visualização em ${n}` });

      it("alterna Kanban/Lista com aria-pressed e persiste no localStorage", async () => {
        render(<AdminTicketFlow selectedUnit={1} />);
        await screen.findByText("A001");
        expect(viewBtn("Kanban")).toHaveAttribute("aria-pressed", "true");
        fireEvent.click(viewBtn("Lista"));
        expect(viewBtn("Lista")).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("region", { name: "Lista de senhas ativas" })).toHaveAttribute("tabindex", "0");
        expect(window.localStorage.getItem("ticketFlow.view")).toBe("list");
        cleanup();
        render(<AdminTicketFlow selectedUnit={1} />);
        await screen.findByText("A001");
        expect(viewBtn("Lista")).toHaveAttribute("aria-pressed", "true");
      });

      it("localStorage indisponível não quebra a tela", async () => {
        const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
        const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
        render(<AdminTicketFlow selectedUnit={1} />);
        await screen.findByText("A001");
        fireEvent.click(viewBtn("Lista"));
        expect(viewBtn("Lista")).toHaveAttribute("aria-pressed", "true");
        spy.mockRestore();
        setSpy.mockRestore();
      });

      it("pagina as linhas (50 por lote) e mostra o total", async () => {
        window.localStorage.setItem("ticketFlow.view", "list");
        getActive.mockResolvedValue(many(120) as never);
        render(<AdminTicketFlow selectedUnit={1} />);
        await screen.findByText("M001");
        const rows = () => screen.getAllByRole("row").length - 1;
        expect(rows()).toBe(50);
        expect(screen.getByText("Mostrando 50 de 120")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Mostrar mais (70 restantes)" }));
        expect(rows()).toBe(100);
      });

      it("Voltar/Pular na lista abre o mesmo diálogo e move a senha certa", async () => {
        window.localStorage.setItem("ticketFlow.view", "list");
        move.mockResolvedValue({ success: true, ticket_id: 3, from_step: 3, to_step: 2, to_step_name: null } as never);
        render(<AdminTicketFlow selectedUnit={1} />);
        await screen.findByText("A003");
        fireEvent.click(screen.getByRole("button", { name: "Voltar senha A003" }));
        expect(screen.getByLabelText(/Motivo/)).toBeInTheDocument();
        fillReason(REASON);
        fireEvent.click(screen.getByRole("button", { name: "Mover senha" }));
        await waitFor(() => expect(move).toHaveBeenCalledWith(3, "back", 3, REASON));
      });
    });
  });
});
