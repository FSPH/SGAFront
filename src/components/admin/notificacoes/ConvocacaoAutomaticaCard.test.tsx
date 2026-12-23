import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/notificacoesWhatsappService", () => ({
  notificacoesWhatsappService: { getConvocacaoAuto: vi.fn(), updateConvocacaoAuto: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService as wa } from "@/services/notificacoesWhatsappService";
import type { ConvocacaoAuto } from "@/shared/notificacoesInternas";
import { ConvocacaoAutomaticaCard } from "./ConvocacaoAutomaticaCard";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const AGENDA = { id: 3, name: "Doação Centro", slug: "doacao-centro", status: "ACTIVE" };
const ELEGIVEIS = [{ id: 3, name: "Doação Centro" }, { id: 4, name: "Mutirão" }];

const estado = (over: Partial<ConvocacaoAuto> = {}): ConvocacaoAuto => ({
  enabled: false, dddPrioritario: "79", agendaId: 3, tipoAlvo: "EXATO", priorizarFrequencia: true, priorizarRecencia: true, maxDestinatarios: 500, cooldownDias: null, agenda: AGENDA, bloqueio: null, agendasElegiveis: ELEGIVEIS,
  updatedAt: null, whatsappConfigured: true, ...over,
});

/** O que o cartão envia no PUT: os padrões do estado() + o que mudou. */
const salvarCom = (over: Record<string, unknown>) => ({
  enabled: false, dddPrioritario: "79", agendaId: 3, tipoAlvo: "EXATO", priorizarFrequencia: true, priorizarRecencia: true, maxDestinatarios: 500, cooldownDias: null, ...over,
});

describe("ConvocacaoAutomaticaCard: parâmetros da fila", () => {
  it("mostra os parâmetros carregados e o resumo da fila", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ tipoAlvo: "COMPATIVEIS", priorizarRecencia: false, maxDestinatarios: 120, cooldownDias: 14 }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByLabelText("Quem chamar")).toHaveValue("COMPATIVEIS");
    expect(screen.getByLabelText(/Priorizar quem doa com frequência/)).toBeChecked();
    expect(screen.getByLabelText(/Priorizar quem doou há menos tempo/)).not.toBeChecked();
    expect(screen.getByLabelText("Máximo de doadores por convocação")).toHaveValue("120");
    expect(screen.getByLabelText("Dias sem receber de novo")).toHaveValue("14");
    expect(screen.getByText(/São chamados os doadores de tipos compatíveis/)).toBeInTheDocument();
    expect(screen.getByText(/No máximo 120 doadores por convocação.*por 14 dia\(s\)/)).toBeInTheDocument();
  });

  it("padrão: só o tipo exato, ambas as prioridades ligadas, teto 500 e cooldown vazio (padrão do servidor)", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByLabelText("Quem chamar")).toHaveValue("EXATO");
    expect(screen.getByLabelText("Dias sem receber de novo")).toHaveValue("");
    expect(screen.getByText(/pelo prazo padrão do servidor/)).toBeInTheDocument();
  });

  it("editar os parâmetros habilita o Salvar e grava todos no PUT (cooldown vazio vira null)", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ tipoAlvo: "COMPATIVEIS", priorizarFrequencia: false, maxDestinatarios: 50, cooldownDias: 0 }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("Quem chamar"), { target: { value: "COMPATIVEIS" } });
    fireEvent.click(screen.getByLabelText(/Priorizar quem doa com frequência/));
    fireEvent.change(screen.getByLabelText("Máximo de doadores por convocação"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Dias sem receber de novo"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith(salvarCom({ tipoAlvo: "COMPATIVEIS", priorizarFrequencia: false, maxDestinatarios: 50, cooldownDias: 0 })));
    fireEvent.change(await screen.findByLabelText("Dias sem receber de novo"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenLastCalledWith(salvarCom({ tipoAlvo: "COMPATIVEIS", priorizarFrequencia: false, maxDestinatarios: 50, cooldownDias: null })));
  });

  it.each([["0"], ["501"], [""]])("teto %j é inválido: mostra erro e bloqueia o Salvar", async (valor) => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("Máximo de doadores por convocação"), { target: { value: valor } });
    expect(screen.getByText("Informe um número de 1 a 500.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("cooldown acima de 365 é inválido; só dígitos são aceitos", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    const campo = await screen.findByLabelText("Dias sem receber de novo");
    fireEvent.change(campo, { target: { value: "400" } });
    expect(screen.getByText("Informe de 0 a 365 dias ou deixe vazio.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(campo, { target: { value: "1a2" } });
    expect(campo).toHaveValue("12");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });
});

describe("ConvocacaoAutomaticaCard", () => {
  it("mostra o estado carregado (desligada, DDD 79)", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText("Desligada")).toBeInTheDocument();
    expect(screen.getByLabelText("DDD prioritário")).toHaveValue("79");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("ligar pede confirmação e só grava depois de confirmar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.click(await screen.findByRole("switch", { name: /^(Ligada|Desligada)$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText(/próximo ciclo \(até ~5 min\)/)).toBeInTheDocument();
    expect(wa.updateConvocacaoAuto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ligar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith(salvarCom({ enabled: true })));
    expect(await screen.findByText("Convocação automática salva.")).toBeInTheDocument();
    expect(screen.getByText("Ligada")).toBeInTheDocument();
  });

  it("desligar e mudar o DDD gravam direto, sem confirmação", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ dddPrioritario: "" }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.click(await screen.findByRole("switch", { name: /^(Ligada|Desligada)$/ }));
    fireEvent.change(screen.getByLabelText("DDD prioritário"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith(salvarCom({ enabled: false, dddPrioritario: "" })));
  });

  it("DDD inválido mostra erro e bloqueia o Salvar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("DDD prioritário"), { target: { value: "7" } });
    expect(screen.getByText(/2 dígitos \(de 11 a 99\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("DDD prioritário"), { target: { value: "0a5" } });
    expect(screen.getByLabelText("DDD prioritário")).toHaveValue("05");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("erro do back no PUT aparece e o estado salvo não muda", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    vi.mocked(wa.updateConvocacaoAuto).mockRejectedValue(new ApiError("Falhou", 400, "VALIDATION", { dddPrioritario: "DDD inválido." }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("DDD prioritário"), { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("DDD inválido.")).toBeInTheDocument();
    expect(screen.getByText("Falhou")).toBeInTheDocument();
  });

  it("falha ao carregar mostra erro com tentar novamente", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockRejectedValueOnce(new Error("Sem rede")).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText("Sem rede")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("Desligada")).toBeInTheDocument();
  });

  it("Evolution não configurada: avisa e não deixa ligar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ whatsappConfigured: false }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText(/Evolution não está configurada/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /^(Ligada|Desligada)$/ })).toBeDisabled();
  });
  it("mostra a agenda salva no select e na ajuda; trocar a agenda grava o novo agendaId", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ enabled: true, agendaId: 4, agenda: { ...AGENDA, id: 4, name: "Mutirão" } }));
    render(<ConvocacaoAutomaticaCard />);
    const select = await screen.findByLabelText("Agenda do link de agendamento");
    expect(select).toHaveValue("3");
    expect(screen.getByText(/Agenda salva: Doação Centro/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith(salvarCom({ enabled: true, agendaId: 4 })));
    expect(await screen.findByText(/Agenda salva: Mutirão/)).toBeInTheDocument();
  });

  it("ligar sem agenda: erro no campo e Salvar bloqueado até escolher", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ agendaId: null, agenda: null, bloqueio: "AGENDA_AUSENTE" }));
    render(<ConvocacaoAutomaticaCard />);
    // desligada: o bloqueio não vira alerta (o job não roda)
    expect(await screen.findByText("Desligada")).toBeInTheDocument();
    expect(screen.queryByText(/Convocação automática parada/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: /^(Ligada|Desligada)$/ }));
    expect(screen.getByText(/Escolha a agenda do link de agendamento para ligar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Agenda do link de agendamento"), { target: { value: "4" } });
    expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("ligada sem agenda (AGENDA_AUSENTE): alerta de convocação parada", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ enabled: true, agendaId: null, agenda: null, bloqueio: "AGENDA_AUSENTE" }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText(/Convocação automática parada: escolha uma agenda ativa/)).toBeInTheDocument();
  });

  it("ligada com agenda que deixou de ser convocável (AGENDA_INDISPONIVEL): alerta e a agenda segue no select como indisponível", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({
      enabled: true, agendaId: 9, agenda: { id: 9, name: "Campanha Antiga", slug: "antiga", status: "INACTIVE" },
      bloqueio: "AGENDA_INDISPONIVEL",
    }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText(/a agenda escolhida não pode receber convocações agora/)).toBeInTheDocument();
    const select = screen.getByLabelText("Agenda do link de agendamento");
    expect(select).toHaveValue("9");
    expect(within(select).getByRole("option", { name: "Campanha Antiga (indisponível)" })).toBeInTheDocument();
  });

  it("sem agendas convocáveis: select desabilitado com a explicação", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ agendaId: null, agenda: null, bloqueio: "AGENDA_AUSENTE", agendasElegiveis: [] }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByLabelText("Agenda do link de agendamento")).toBeDisabled();
    expect(screen.getByText(/Nenhuma agenda ativa para receber convocações/)).toBeInTheDocument();
  });

  it("422 AGENDA_INDISPONIVEL no PUT: motivo no campo da agenda", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    vi.mocked(wa.updateConvocacaoAuto).mockRejectedValue(
      new ApiError("A agenda escolhida não pode receber convocações agora", 422, "AGENDA_INDISPONIVEL", { agendaId: "Agenda inativa" }),
    );
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("Agenda do link de agendamento"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Agenda inativa")).toBeInTheDocument();
    expect(screen.getByLabelText("Agenda do link de agendamento")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });
});
