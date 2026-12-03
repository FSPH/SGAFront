import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { listActionTypes: vi.fn(), createActionType: vi.fn(), updateActionType: vi.fn(), deleteActionType: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { captacaoService } from "@/services/captacaoService";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { TipoAcaoList } from "./TipoAcaoList";

const svc = vi.mocked(captacaoService);
const tipo = (id: number, nome: string, over: Partial<ActionTypeDto> = {}): ActionTypeDto => ({
  id, nome, descricao: `Para ${nome}`, ativo: true, campaignCount: 0, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", ...over,
});
const seed = () => [tipo(1, "Mutirão", { campaignCount: 3 }), tipo(2, "Feira"), tipo(3, "Antigo", { ativo: false, campaignCount: 1 })];

beforeEach(() => svc.listActionTypes.mockImplementation(async () => ({ items: seed(), total: 3 })));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const rows = async () => within(await screen.findByRole("list", { name: "Tipos de ação" })).getAllByRole("listitem");

describe("TipoAcaoList", () => {
  it("lista por nome com descrição, uso e situação; mostra a nota explicativa", async () => {
    render(<TipoAcaoList />);
    const r = await rows();
    expect(r.map((x) => x.querySelector("button")?.textContent)).toEqual(["Antigo", "Feira", "Mutirão"]);
    expect(r[1]).toHaveTextContent("Para Feira");
    expect(r[1]).toHaveTextContent("Nenhuma");
    expect(r[2]).toHaveTextContent("3 campanhas");
    expect(r[0]).toHaveTextContent("1 campanha");
    expect(r[0]).toHaveTextContent("Inativo");
    expect(r[1]).toHaveTextContent("Ativo");
    expect(within(r[0]).getByRole("button", { name: "Ativar tipo Antigo" })).toBeInTheDocument();
    expect(within(r[1]).getByRole("button", { name: "Desativar tipo Feira" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Excluir só é possível para tipos que nenhuma campanha usa.");
  });

  it("Editar abre o painel e recolhe a tabela (sem descrição e ações); fechar restaura", async () => {
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar tipo Mutirão" }));
    const aside = screen.getByRole("complementary", { name: "Editar tipo de ação" });
    expect(aside).toHaveTextContent("O nome aparece como opção nas campanhas. A descrição ajuda a equipe a escolher o tipo certo.");
    expect(within(aside).getByLabelText("Nome do tipo *")).toHaveValue("Mutirão");
    expect(within(aside).getByLabelText("Para que serve")).toHaveValue("Para Mutirão");
    expect(aside).toHaveTextContent("Usado em 3 campanhas. Mudar o nome atualiza essas campanhas também.");
    expect(screen.queryByRole("button", { name: "Excluir tipo Mutirão" })).not.toBeInTheDocument();
    expect(screen.queryByText("Para Feira")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar painel" }));
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir tipo Mutirão" })).toBeInTheDocument();
  });

  it("Novo tipo: cria com nome e descrição, mostra 'Tipo salvo.' e recarrega; novo salvar edita o criado (PATCH)", async () => {
    svc.createActionType.mockResolvedValue(tipo(7, "Corrida", { descricao: "Evento esportivo" }));
    svc.updateActionType.mockResolvedValue(tipo(7, "Corrida solidária", { descricao: "Evento esportivo" }));
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: /Novo tipo/ }));
    const aside = screen.getByRole("complementary", { name: "Novo tipo de ação" });
    fireEvent.change(within(aside).getByLabelText("Nome do tipo *"), { target: { value: "  Corrida " } });
    fireEvent.change(within(aside).getByLabelText("Para que serve"), { target: { value: "Evento esportivo" } });
    // Pré-visualização na campanha.
    expect(aside).toHaveTextContent("Corrida: Evento esportivo");
    fireEvent.click(within(aside).getByRole("button", { name: "Salvar tipo" }));
    expect(await within(aside).findByText("Tipo salvo.")).toBeInTheDocument();
    expect(svc.createActionType).toHaveBeenCalledWith({ nome: "Corrida", descricao: "Evento esportivo" });
    await waitFor(() => expect(svc.listActionTypes).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("complementary", { name: "Editar tipo de ação" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nome do tipo *"), { target: { value: "Corrida solidária" } });
    expect(screen.queryByText("Tipo salvo.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar tipo" }));
    await waitFor(() => expect(svc.updateActionType).toHaveBeenCalledWith(7, { nome: "Corrida solidária", descricao: "Evento esportivo" }));
    expect(svc.createActionType).toHaveBeenCalledTimes(1);
  });

  it("validação: nome vazio, nome repetido (local e 409) e erro genérico; descrição vazia limpa (null)", async () => {
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: /Novo tipo/ }));
    const save = () => fireEvent.click(screen.getByRole("button", { name: "Salvar tipo" }));
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Dê um nome ao tipo.");
    fireEvent.change(screen.getByLabelText("Nome do tipo *"), { target: { value: "mutirao" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe um tipo com esse nome.");
    expect(svc.createActionType).not.toHaveBeenCalled();

    svc.createActionType.mockRejectedValueOnce(new ApiError("dup", 409, "ACTION_TYPE_CONFLICT", { nome: "dup" }));
    fireEvent.change(screen.getByLabelText("Nome do tipo *"), { target: { value: "Outro nome" } });
    save();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Já existe um tipo com esse nome."));

    svc.createActionType.mockRejectedValueOnce(new Error("Falha de rede"));
    fireEvent.change(screen.getByLabelText("Nome do tipo *"), { target: { value: "Mais um" } });
    save();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Falha de rede"));
  });

  it("editar e apagar a descrição envia null", async () => {
    svc.updateActionType.mockResolvedValue(tipo(2, "Feira", { descricao: null }));
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar tipo Feira" }));
    fireEvent.change(screen.getByLabelText("Para que serve"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar tipo" }));
    await waitFor(() => expect(svc.updateActionType).toHaveBeenCalledWith(2, { nome: "Feira", descricao: null }));
  });

  it("Desativar e Ativar chamam o servidor e recarregam; erro vira alerta", async () => {
    svc.updateActionType.mockResolvedValue(tipo(2, "Feira"));
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Desativar tipo Feira" }));
    await waitFor(() => expect(svc.updateActionType).toHaveBeenCalledWith(2, { ativo: false }));
    expect(await screen.findByText("O tipo Feira foi desativado.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ativar tipo Antigo" }));
    await waitFor(() => expect(svc.updateActionType).toHaveBeenCalledWith(3, { ativo: true }));
    await waitFor(() => expect(svc.listActionTypes).toHaveBeenCalledTimes(3));

    svc.updateActionType.mockRejectedValueOnce(new Error("Sem permissão"));
    fireEvent.click(screen.getByRole("button", { name: "Desativar tipo Feira" }));
    expect(await screen.findByText("Sem permissão")).toBeInTheDocument();
  });

  it("Excluir tipo sem uso: confirma no diálogo e exclui", async () => {
    svc.deleteActionType.mockResolvedValue({ success: true });
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir tipo Feira" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Excluir tipo de ação?");
    expect(dialog).toHaveTextContent("O tipo Feira será excluído. Nenhuma campanha usa este tipo.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir tipo" }));
    await waitFor(() => expect(svc.deleteActionType).toHaveBeenCalledWith(2));
    expect(await screen.findByText("O tipo Feira foi excluído.")).toBeInTheDocument();
  });

  it("Excluir tipo em uso: explica, não exclui e oferece Desativar tipo", async () => {
    svc.updateActionType.mockResolvedValue(tipo(1, "Mutirão", { ativo: false }));
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir tipo Mutirão" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Não é possível excluir");
    expect(dialog).toHaveTextContent("O tipo Mutirão é usado em 3 campanhas.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Desativar tipo" }));
    await waitFor(() => expect(svc.updateActionType).toHaveBeenCalledWith(1, { ativo: false }));
    expect(svc.deleteActionType).not.toHaveBeenCalled();
  });

  it("Excluir tipo em uso e já inativo: Voltar fecha; Entendi só fecha (nada é chamado)", async () => {
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir tipo Antigo" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: "Voltar" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(svc.updateActionType).not.toHaveBeenCalled();
    expect(svc.deleteActionType).not.toHaveBeenCalled();
  });

  it("409 TYPE_IN_USE ao excluir (outra pessoa passou a usar): recarrega e mostra o aviso de uso; outro erro vira alerta", async () => {
    svc.deleteActionType.mockRejectedValueOnce(new ApiError("em uso", 409, "TYPE_IN_USE", undefined, undefined, { campaignCount: 2 }));
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir tipo Feira" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir tipo" }));
    const dialog = await screen.findByText("Não é possível excluir");
    expect(dialog.closest("[role=alertdialog]")).toHaveTextContent("O tipo Feira é usado em 2 campanhas.");
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    svc.deleteActionType.mockRejectedValueOnce(new Error("Indisponível"));
    fireEvent.click(screen.getByRole("button", { name: "Excluir tipo Feira" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir tipo" }));
    expect(await screen.findByText("Indisponível")).toBeInTheDocument();
  });

  it("lista vazia mostra o convite para criar o primeiro tipo; falha de carga mostra o erro", async () => {
    svc.listActionTypes.mockResolvedValueOnce({ items: [], total: 0 });
    render(<TipoAcaoList />);
    fireEvent.click(await screen.findByRole("button", { name: /Criar primeiro tipo/ }));
    expect(screen.getByRole("complementary", { name: "Novo tipo de ação" })).toBeInTheDocument();
    cleanup();

    svc.listActionTypes.mockRejectedValueOnce(new Error("Servidor fora do ar"));
    render(<TipoAcaoList />);
    expect(await screen.findByText(/Servidor fora do ar/)).toBeInTheDocument();
  });
});
