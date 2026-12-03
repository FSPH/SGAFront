import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { listActionTypes: vi.fn(), createActionType: vi.fn() } }));

import { ApiError } from "@/lib/apiClient";
import { captacaoService } from "@/services/captacaoService";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { ActionTypePicker } from "./ActionTypePicker";

const svc = vi.mocked(captacaoService);
const tipo = (id: number, nome: string, over: Partial<ActionTypeDto> = {}): ActionTypeDto => ({
  id, nome, descricao: null, ativo: true, campaignCount: 0, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...over,
});

beforeEach(() => svc.listActionTypes.mockResolvedValue({ items: [tipo(1, "Mutirão", { descricao: "Coleta em local público." }), tipo(2, "Feira"), tipo(3, "Antigo", { ativo: false })], total: 3 }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderPicker = (value = "", onSelect = vi.fn(), error?: string) => {
  render(<ActionTypePicker id="campo" value={value} error={error} onSelect={onSelect} />);
  return onSelect;
};

describe("ActionTypePicker", () => {
  it("mostra só os tipos ativos como chips; escolher chama onSelect; o escolhido mostra '<nome>: <descrição>'", async () => {
    const onSelect = renderPicker();
    const group = await screen.findByRole("radiogroup", { name: "Tipo de ação" });
    await within(group).findByRole("radio", { name: "Mutirão" });
    expect(within(group).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Mutirão", "Feira"]);
    fireEvent.click(within(group).getByRole("radio", { name: "Mutirão" }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 1, nome: "Mutirão" }));
    cleanup();
    renderPicker("1");
    expect(await screen.findByText("Mutirão: Coleta em local público.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Mutirão" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Feira" })).toHaveAttribute("aria-checked", "false");
  });

  it("na edição o tipo atual aparece mesmo inativo; mostra o erro do campo", async () => {
    renderPicker("3", vi.fn(), "Selecione o tipo de ação");
    expect(await screen.findByRole("radio", { name: /Antigo/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Selecione o tipo de ação")).toBeInTheDocument();
  });

  it("+ Outro abre o bloco, cria o tipo, seleciona e confirma", async () => {
    svc.createActionType.mockResolvedValue(tipo(9, "Corrida", { descricao: "Evento esportivo" }));
    const onSelect = renderPicker();
    await screen.findByRole("radio", { name: "Mutirão" });
    fireEvent.click(screen.getByRole("button", { name: /Outro/ }));
    const block = screen.getByRole("region", { name: "Criar novo tipo de ação" });
    fireEvent.change(within(block).getByLabelText("Nome do tipo *"), { target: { value: " Corrida " } });
    fireEvent.change(within(block).getByLabelText("Para que serve (opcional)"), { target: { value: "Evento esportivo" } });
    fireEvent.click(within(block).getByRole("button", { name: "Criar e selecionar" }));
    await waitFor(() => expect(svc.createActionType).toHaveBeenCalledWith({ nome: "Corrida", descricao: "Evento esportivo" }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 9 })));
    expect(await screen.findByText("Tipo “Corrida” criado e selecionado.")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Criar novo tipo de ação" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Corrida" })).toBeInTheDocument();
  });

  it("erros: nome vazio, nome repetido (local e 409), falha genérica; Cancelar fecha e limpa", async () => {
    renderPicker();
    await screen.findByRole("radio", { name: "Mutirão" });
    fireEvent.click(screen.getByRole("button", { name: /Outro/ }));
    const block = () => screen.getByRole("region", { name: "Criar novo tipo de ação" });
    const create = () => fireEvent.click(within(block()).getByRole("button", { name: "Criar e selecionar" }));
    create();
    expect(within(block()).getByRole("alert")).toHaveTextContent("Dê um nome ao novo tipo.");
    fireEvent.change(within(block()).getByLabelText("Nome do tipo *"), { target: { value: "mutirao" } });
    create();
    expect(within(block()).getByRole("alert")).toHaveTextContent("Já existe um tipo com esse nome. Escolha-o na lista acima.");
    expect(svc.createActionType).not.toHaveBeenCalled();

    svc.createActionType.mockRejectedValueOnce(new ApiError("dup", 409, "ACTION_TYPE_CONFLICT", { nome: "dup" }));
    fireEvent.change(within(block()).getByLabelText("Nome do tipo *"), { target: { value: "Nova" } });
    create();
    await waitFor(() => expect(within(block()).getByRole("alert")).toHaveTextContent("Escolha-o na lista acima."));

    svc.createActionType.mockRejectedValueOnce(new Error("Sem conexão"));
    create();
    await waitFor(() => expect(within(block()).getByRole("alert")).toHaveTextContent("Sem conexão"));

    fireEvent.click(within(block()).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("region", { name: "Criar novo tipo de ação" })).not.toBeInTheDocument();
  });

  it("Enter no nome cria sem enviar o formulário externo; falha de carga oferece tentar de novo", async () => {
    svc.createActionType.mockResolvedValue(tipo(9, "Corrida"));
    renderPicker();
    await screen.findByRole("radio", { name: "Mutirão" });
    fireEvent.click(screen.getByRole("button", { name: /Outro/ }));
    const input = screen.getByLabelText("Nome do tipo *");
    fireEvent.change(input, { target: { value: "Corrida" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(svc.createActionType).toHaveBeenCalledTimes(1));
    cleanup();

    svc.listActionTypes.mockRejectedValueOnce(new Error("Falhou"));
    renderPicker();
    expect(await screen.findByRole("alert")).toHaveTextContent("Falhou");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("radio", { name: "Mutirão" })).toBeInTheDocument();
  });
});
