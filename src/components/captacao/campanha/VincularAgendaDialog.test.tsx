import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { listAgendas: vi.fn(), linkCampanhaAgenda: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { makeAgenda } from "../testFixtures";
import { VincularAgendaDialog } from "./VincularAgendaDialog";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const svc = vi.mocked(captacaoService);
const campanha = { id: 3, name: "Mutirão de Verão", unitId: 1, serviceId: 10, timezone: "America/Sao_Paulo", effectiveStatus: "ACTIVE" as const };

const setup = (over: Partial<typeof campanha> = {}) => {
  const onOpenChange = vi.fn();
  const onChanged = vi.fn();
  render(<VincularAgendaDialog open onOpenChange={onOpenChange} campanha={{ ...campanha, ...over }} onChanged={onChanged} />);
  return { onOpenChange, onChanged };
};
const pick = async (name: string) => fireEvent.click(await screen.findByLabelText(`Vincular agenda ${name}`));

describe("VincularAgendaDialog", () => {
  it("busca só agendas sem campanha da unidade/serviço e filtra por fuso; Vincular fica desabilitado até escolher", async () => {
    svc.listAgendas.mockResolvedValue([
      makeAgenda({ id: 1, name: "Boa", status: "DRAFT" }),
      makeAgenda({ id: 2, name: "Outro fuso", timezone: "America/Manaus" }),
      makeAgenda({ id: 3, name: "De outra campanha", campanhaId: 9 }),
      makeAgenda({ id: 4, name: "Outro serviço", serviceId: 99 }),
    ]);
    setup();
    await pick("Boa");
    expect(svc.listAgendas).toHaveBeenCalledWith({ unitId: 1, serviceId: 10, semCampanha: true });
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Vincular" })).toBeEnabled();
  });

  it("estado vazio explica os critérios e que trocar de campanha exige desvincular", async () => {
    svc.listAgendas.mockResolvedValue([]);
    setup();
    expect(await screen.findByText(/Nenhuma agenda elegível/)).toBeInTheDocument();
    expect(screen.getByText(/desvincule-a da atual primeiro/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vincular" })).toBeDisabled();
  });

  it("falha ao carregar: mostra o erro e permite tentar de novo", async () => {
    svc.listAgendas.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce([]);
    setup();
    expect(await screen.findByRole("alert")).toHaveTextContent("rede");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText(/Nenhuma agenda elegível/)).toBeInTheDocument();
  });

  it("agenda DRAFT com campanha ativa vincula direto, sem aviso", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "Boa", status: "DRAFT" })]);
    const agenda = makeAgenda({ id: 1, name: "Boa", campanhaId: 3 });
    svc.linkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda });
    const { onOpenChange, onChanged } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    await waitFor(() => expect(svc.linkCampanhaAgenda).toHaveBeenCalledWith(3, 1));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onChanged).toHaveBeenCalledWith(agenda);
  });

  it("agenda ACTIVE: pede confirmação avisando que ficará invisível ao público; só então vincula", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "No ar", status: "ACTIVE" })]);
    svc.linkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 1, campanhaId: 3 }) });
    setup();
    await pick("No ar");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/ficará invisível ao público até a campanha abrir/)).toBeInTheDocument();
    expect(svc.linkCampanhaAgenda).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar e vincular" }));
    await waitFor(() => expect(svc.linkCampanhaAgenda).toHaveBeenCalledWith(3, 1));
  });

  it("campanha que não está ACTIVE também exige a confirmação, mesmo com agenda em rascunho", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "Boa", status: "DRAFT" })]);
    setup({ effectiveStatus: "DRAFT" as never });
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByRole("button", { name: "Confirmar e vincular" })).toBeInTheDocument();
  });

  it("erro de domínio: mensagem clara com a contagem, recarrega a lista e avisa o pai", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "Boa", status: "DRAFT" })]);
    svc.linkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD", undefined, undefined, { appointmentsOutside: 4 }));
    const { onChanged, onOpenChange } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/4 agendamento\(s\) desta agenda fora do período/)).toBeInTheDocument();
    await waitFor(() => expect(svc.listAgendas).toHaveBeenCalledTimes(2));
    expect(onChanged).toHaveBeenCalledWith();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("Cancelar fecha o diálogo", async () => {
    svc.listAgendas.mockResolvedValue([]);
    const { onOpenChange } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("fechado (open=false): não busca agendas", () => {
    render(<VincularAgendaDialog open={false} onOpenChange={vi.fn()} campanha={campanha} onChanged={vi.fn()} />);
    expect(svc.listAgendas).not.toHaveBeenCalled();
  });
});

describe("VincularAgendaDialog: erros e confirmação", () => {
  const oneDraft = () => svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "Boa", status: "DRAFT" })]);

  it("AGENDA_ALREADY_LINKED: mensagem de desvincular antes, recarrega a lista e avisa o pai sem fechar", async () => {
    oneDraft();
    svc.linkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "AGENDA_ALREADY_LINKED"));
    const { onChanged, onOpenChange } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/já está vinculada a outra campanha/)).toBeInTheDocument();
    await waitFor(() => expect(svc.listAgendas).toHaveBeenCalledTimes(2));
    expect(onChanged).toHaveBeenCalledWith();
    expect(onOpenChange).not.toHaveBeenCalled();
    // a seleção é limpa: nada a vincular até escolher de novo
    expect(await screen.findByRole("button", { name: "Vincular" })).toBeDisabled();
  });

  it("CAMPAIGN_CLOSED também recarrega e mostra a mensagem de campanha encerrada", async () => {
    oneDraft();
    svc.linkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "CAMPAIGN_CLOSED"));
    const { onChanged } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/encerrada ou cancelada/)).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalledWith();
  });

  it("erro genérico (500): mostra a mensagem, NÃO recarrega nem avisa o pai e mantém a seleção", async () => {
    oneDraft();
    svc.linkCampanhaAgenda.mockRejectedValueOnce(new ApiError("Falha interna", 500, "INTERNAL"));
    const { onChanged, onOpenChange } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText("Falha interna")).toBeInTheDocument();
    expect(svc.listAgendas).toHaveBeenCalledTimes(1);
    expect(onChanged).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Vincular" })).toBeEnabled();
  });

  it("erro após confirmar o aviso (agenda ACTIVE) volta ao estado sem confirmação", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "No ar", status: "ACTIVE" })]);
    svc.linkCampanhaAgenda.mockRejectedValueOnce(new ApiError("Falha interna", 500, "INTERNAL"));
    setup();
    await pick("No ar");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar e vincular" }));
    expect(await screen.findByText("Falha interna")).toBeInTheDocument();
    expect(screen.queryByText(/ficará invisível ao público/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vincular" })).toBeInTheDocument();
  });

  it("trocar a seleção durante a confirmação cancela o aviso e não chama a API", async () => {
    svc.listAgendas.mockResolvedValue([
      makeAgenda({ id: 1, name: "No ar", status: "ACTIVE" }),
      makeAgenda({ id: 2, name: "Outra", status: "ACTIVE" }),
    ]);
    setup();
    await pick("No ar");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/ficará invisível ao público/)).toBeInTheDocument();
    await pick("Outra");
    expect(screen.queryByText(/ficará invisível ao público/)).not.toBeInTheDocument();
    expect(svc.linkCampanhaAgenda).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Vincular" })).toBeInTheDocument();
  });

  it("confirmar o aviso chama a API exatamente uma vez", async () => {
    svc.listAgendas.mockResolvedValue([makeAgenda({ id: 1, name: "No ar", status: "ACTIVE" })]);
    svc.linkCampanhaAgenda.mockResolvedValue({ campaignId: 3, agenda: makeAgenda({ id: 1, campanhaId: 3 }) });
    setup();
    await pick("No ar");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar e vincular" }));
    await waitFor(() => expect(svc.linkCampanhaAgenda).toHaveBeenCalledTimes(1));
  });

  it("durante o salvamento, Cancelar e a seleção ficam desabilitados e Escape não fecha", async () => {
    oneDraft();
    let resolve!: (v: never) => void;
    svc.linkCampanhaAgenda.mockReturnValue(new Promise((r) => { resolve = r as never; }));
    const { onOpenChange } = setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled());
    expect(screen.getByLabelText("Vincular agenda Boa")).toBeDisabled();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    resolve({ campaignId: 3, agenda: makeAgenda({ id: 1, campanhaId: 3 }) } as never);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("APPOINTMENTS_OUTSIDE_PERIOD sem contagem no corpo usa o texto genérico", async () => {
    oneDraft();
    svc.linkCampanhaAgenda.mockRejectedValue(new ApiError("x", 409, "APPOINTMENTS_OUTSIDE_PERIOD"));
    setup();
    await pick("Boa");
    fireEvent.click(screen.getByRole("button", { name: "Vincular" }));
    expect(await screen.findByText(/Há agendamentos desta agenda fora do período/)).toBeInTheDocument();
  });
});
