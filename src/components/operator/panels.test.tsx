import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ActiveTicketCard, EmptyAttendance, type ActiveTicketVM } from "./ActiveTicketCard";
import { primaryLabel } from "./operatorView";
import { QueuePanel, type QueueItemVM } from "./QueuePanel";
import { RoomPicker, type RoomGroupVM } from "./RoomPicker";
import { OutOfOrderDialog } from "./OutOfOrderDialog";
import { CancelReasonDialog, OTHER_REASON_ID } from "./CancelReasonDialog";
import { OperatorKpis } from "./OperatorTopbar";

afterEach(cleanup);

const ticket = (over: Partial<ActiveTicketVM> = {}): ActiveTicketVM => ({ id: 1, ticket_number: "DS-014", status: "in_service", service_name: "Doação de sangue", customer_name: "Maria Souza", notes: "Trouxe documento", has_next_step: true, ...over });

describe("ActiveTicketCard", () => {
  const base = { tickets: [ticket()], activeId: 1, onActive: vi.fn(), stepName: "Triagem clínica", elapsed: "6:12", recallSeconds: 0, loading: false, notes: "", onNotes: vi.fn(), onPrimary: vi.fn(), onRecall: vi.fn(), onAbsent: vi.fn(), onForward: vi.fn() };

  it("mostra senha, nome, serviço e etapa, tempo, observações e aciona as ações", () => {
    const h = { onPrimary: vi.fn(), onRecall: vi.fn(), onAbsent: vi.fn(), onForward: vi.fn(), onNotes: vi.fn() };
    render(<ActiveTicketCard {...base} {...h} />);
    expect(screen.getByText("DS-014")).toBeInTheDocument();
    expect(screen.getByText("Maria Souza")).toBeInTheDocument();
    expect(screen.getByText("Doação de sangue · etapa Triagem clínica")).toBeInTheDocument();
    expect(screen.getByLabelText("Tempo")).toHaveTextContent("6:12");
    expect(screen.getByText("Trouxe documento")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pausar" }));
    expect(h.onPrimary).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ausente" }));
    expect(h.onAbsent).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Encaminhar atendimento" }));
    expect(h.onForward).toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText("Digite sua anotação aqui..."), { target: { value: "ok" } });
    expect(h.onNotes).toHaveBeenCalledWith("ok");
  });

  it("rótulo da ação principal por status e Rechamar bloqueado em atendimento", () => {
    expect([primaryLabel("called"), primaryLabel("in_service"), primaryLabel("paused"), primaryLabel("absent")]).toEqual(["Iniciar", "Pausar", "Retomar", "Iniciar"]);
    render(<ActiveTicketCard {...base} />);
    expect(screen.getByRole("button", { name: "Rechamar" })).toBeDisabled();
  });

  it("chamada: Rechamar libera após o cooldown e mostra a contagem enquanto espera; encaminhar só em atendimento/pausa", () => {
    render(<ActiveTicketCard {...base} tickets={[ticket({ status: "called" })]} recallSeconds={7} />);
    expect(screen.getByRole("button", { name: "7s" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Encaminhar atendimento" })).toBeDisabled();
    cleanup();
    render(<ActiveTicketCard {...base} tickets={[ticket({ status: "called" })]} />);
    expect(screen.getByRole("button", { name: "Rechamar" })).toBeEnabled();
  });

  it("última etapa: 'Finalizar atendimento'; sem observação mostra o vazio; várias senhas viram abas", () => {
    render(<ActiveTicketCard {...base} tickets={[ticket({ has_next_step: false, notes: null }), ticket({ id: 2, ticket_number: "DS-015" })]} />);
    expect(screen.getByRole("button", { name: "Finalizar atendimento" })).toBeInTheDocument();
    expect(screen.getByText("Nenhuma observação anterior.")).toBeInTheDocument();
    expect(within(screen.getByRole("tablist")).getAllByRole("tab")).toHaveLength(2);
  });

  it("estado vazio informa a fila", () => {
    render(<EmptyAttendance waiting={3} />);
    expect(screen.getByText(/Há/)).toHaveTextContent("3 pessoas");
    cleanup();
    render(<EmptyAttendance waiting={0} />);
    expect(screen.getByText("Fila de espera vazia no momento.")).toBeInTheDocument();
  });
});

describe("QueuePanel", () => {
  const NOW = Date.parse("2026-10-19T12:20:00Z");
  const queue: QueueItemVM[] = [
    { id: 1, ticket_number: "DS-015", customer_name: "Larissa", service_name: "Doação", createdAt: "2026-10-19T12:02:00Z", is_priority: 1, priority_type: "gestante", priority_name: "Gestante" },
    { id: 2, ticket_number: "DS-016", customer_name: "Carlos", service_name: "Doação", createdAt: "2026-10-19T12:08:00Z" },
  ];
  const history = [
    { id: 10, ticket_number: "DS-013", customer_name: "Bruno", status: "waiting", _display_status: "step_done" },
    { id: 11, ticket_number: "DS-012", customer_name: "Juliana", status: "absent" },
  ];
  const props = { queue, nextId: 1, history, nowMs: NOW, loading: false, notice: "", onCallNext: vi.fn(), onCallOutOfOrder: vi.fn(), onRecall: vi.fn() };

  it("fila: tempo de espera, megafone só fora da ordem e Chamar próximo", () => {
    const h = { onCallNext: vi.fn(), onCallOutOfOrder: vi.fn() };
    render(<QueuePanel {...props} {...h} />);
    expect(screen.getByRole("tab", { name: "Fila de espera (2)" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Doação · 18 min")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Chamar DS-015 agora/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Chamar DS-016 agora, fora da ordem" }));
    expect(h.onCallOutOfOrder).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole("button", { name: "Chamar próximo" }));
    expect(h.onCallNext).toHaveBeenCalled();
  });

  it("aviso de chamada fora da ordem aparece e fila vazia desabilita Chamar próximo", () => {
    render(<QueuePanel {...props} queue={[]} notice="DS-016 chamada fora da ordem" />);
    expect(screen.getByRole("status")).toHaveTextContent("fora da ordem");
    expect(screen.getByRole("button", { name: "Chamar próximo" })).toBeDisabled();
    expect(screen.getByText("Fila vazia.")).toBeInTheDocument();
  });

  it("histórico: resumo filtra, busca filtra, vazio informa e ausente pode rechamar", () => {
    const onRecall = vi.fn();
    render(<QueuePanel {...props} onRecall={onRecall} />);
    fireEvent.click(screen.getByRole("tab", { name: "Histórico recente" }));
    const summary = screen.getByRole("group", { name: "Resumo do histórico" });
    expect(within(summary).getByRole("button", { name: /Ausentes/ })).toHaveTextContent("1");
    fireEvent.click(within(summary).getByRole("button", { name: /Ausentes/ }));
    expect(screen.queryByText("DS-013")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Rechamar" }));
    expect(onRecall).toHaveBeenCalledWith(11);
    fireEvent.change(screen.getByLabelText("Buscar no histórico"), { target: { value: "zzz" } });
    expect(screen.getByText("Nenhum atendimento encontrado com esse filtro.")).toBeInTheDocument();
  });
});

describe("RoomPicker", () => {
  const groups: RoomGroupVM[] = [
    { label: "Etapa 1: Recepção", rooms: [
      { id: 1, name: "Recepção 1", badge: "Ocupada", tone: "ocup", services: "Doação", extra: "Senha AT-033", occupancy: "1/1", blocked: false, override: true },
      { id: 2, name: "Recepção 2", badge: "Livre", tone: "livre", services: "Doação", extra: "", occupancy: "0/1", blocked: false, override: false },
      { id: 3, name: "Triagem 3", badge: "Inativa", tone: "inat", services: "Doação", extra: "", occupancy: "0/1", blocked: true, override: false },
    ] },
  ];
  const props = { units: [{ id: 1, name: "HEMOSE" }], services: [{ id: 5, name: "Doação de sangue" }], unitId: 1, serviceId: 5, onUnit: vi.fn(), onService: vi.fn(), groups, pickedId: null, onPick: vi.fn(), isAdmin: false, onEnter: vi.fn(), onEnterAsAdmin: vi.fn() };

  it("lista salas por etapa, bloqueia inativa e escolhe sem entrar; entrar só com sala escolhida", () => {
    const onPick = vi.fn(), onEnter = vi.fn();
    const { rerender } = render(<RoomPicker {...props} onPick={onPick} onEnter={onEnter} />);
    expect(screen.getByText("Etapa 1: Recepção")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Triagem 3/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Entrar na sala" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Recepção 2/ }));
    expect(onPick).toHaveBeenCalledWith(2);
    rerender(<RoomPicker {...props} pickedId={2} onPick={onPick} onEnter={onEnter} />);
    expect(screen.getAllByText("Recepção 2").length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("button", { name: "Entrar na sala" }));
    expect(onEnter).toHaveBeenCalled();
  });

  it("sala cheia só administrador: botão normal desabilitado e administrador habilitado; não-admin não vê o botão", () => {
    const onEnterAsAdmin = vi.fn();
    const { rerender } = render(<RoomPicker {...props} pickedId={1} isAdmin onEnterAsAdmin={onEnterAsAdmin} />);
    expect(screen.getByRole("button", { name: "Entrar na sala" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Entrar como administrador" }));
    expect(onEnterAsAdmin).toHaveBeenCalled();
    rerender(<RoomPicker {...props} pickedId={1} isAdmin={false} />);
    expect(screen.queryByRole("button", { name: "Entrar como administrador" })).not.toBeInTheDocument();
  });

  it("passos: unidade/serviço disparam callbacks; sem serviço mostra a orientação", () => {
    const onUnit = vi.fn(), onService = vi.fn();
    render(<RoomPicker {...props} serviceId={null} onUnit={onUnit} onService={onService} />);
    expect(screen.getByText("Escolha a unidade e o serviço para ver as salas.")).toBeInTheDocument();
    // Radix Select no jsdom: faltam APIs de ponteiro/scroll que o menu usa ao abrir.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    Element.prototype.scrollIntoView ??= () => {};
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Serviço" }), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "Doação de sangue" }));
    expect(onService).toHaveBeenCalledWith(5);
    expect(screen.getByRole("combobox", { name: "Unidade" })).toHaveTextContent("HEMOSE");
    expect(onUnit).not.toHaveBeenCalled();
  });
});

describe("OutOfOrderDialog", () => {
  it("exige motivo, mostra a próxima pela regra e confirma com o código", () => {
    const onConfirm = vi.fn(), onCancel = vi.fn();
    render(<OutOfOrderDialog open ticket={{ number: "DS-019", name: "Antônio" }} next={{ number: "DS-015", name: "Larissa", priorityName: "Gestante" }} onCancel={onCancel} onConfirm={onConfirm} />);
    expect(screen.getByText("Chamar DS-019 fora da ordem?")).toBeInTheDocument();
    expect(screen.getByText(/DS-015 · Larissa \(Gestante\)/)).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Chamar agora" });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Necessidade urgente" }));
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith("necessidade_urgente");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("CancelReasonDialog", () => {
  const reasons = [{ id: 1, label: "Usuário desistiu" }, { id: 2, label: "Inapto na triagem" }];
  const base = { open: true, reasons, selectedId: null, other: "", onSelect: vi.fn(), onOther: vi.fn(), onBack: vi.fn(), onConfirm: vi.fn() };

  it("exige escolher um motivo; selecionar chama onSelect; Voltar volta", () => {
    const onSelect = vi.fn(), onBack = vi.fn();
    render(<CancelReasonDialog {...base} onSelect={onSelect} onBack={onBack} />);
    expect(screen.getByRole("button", { name: "Finalizar atendimento" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Inapto na triagem" }));
    expect(onSelect).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onBack).toHaveBeenCalled();
  });

  it("'Outros' pede o texto; sem catálogo só o texto; confirma habilitado com texto", () => {
    const { rerender } = render(<CancelReasonDialog {...base} selectedId={OTHER_REASON_ID} />);
    expect(screen.getByLabelText(/Descreva o motivo/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finalizar atendimento" })).toBeDisabled();
    rerender(<CancelReasonDialog {...base} selectedId={OTHER_REASON_ID} other="Saiu" />);
    expect(screen.getByRole("button", { name: "Finalizar atendimento" })).toBeEnabled();
    rerender(<CancelReasonDialog {...base} reasons={[]} selectedId={OTHER_REASON_ID} other="" />);
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("motivo catalogado selecionado habilita a confirmação", () => {
    const onConfirm = vi.fn();
    render(<CancelReasonDialog {...base} selectedId={1} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Finalizar atendimento" }));
    expect(onConfirm).toHaveBeenCalled();
  });
});

describe("OperatorKpis", () => {
  it("Ausentes só vira alerta quando há ausentes", () => {
    const { container, rerender } = render(<OperatorKpis waiting={9} priority={3} mine={14} avg="6 min" absent={2} />);
    expect(container.querySelectorAll("[data-alert=true]")).toHaveLength(1);
    rerender(<OperatorKpis waiting={9} priority={3} mine={14} avg="—" absent={0} />);
    expect(container.querySelectorAll("[data-alert=true]")).toHaveLength(0);
  });
});
