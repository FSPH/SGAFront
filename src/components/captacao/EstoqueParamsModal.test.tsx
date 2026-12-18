import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { EstoqueParamDto } from "@/services/estoqueParamsService";

const svc = vi.hoisted(() => ({ getParams: vi.fn(), patchParam: vi.fn() }));
vi.mock("@/services/estoqueParamsService", async (orig) => ({
  ...(await orig<typeof import("@/services/estoqueParamsService")>()),
  estoqueParamsService: svc,
}));

import { EstoqueParamsModal } from "./EstoqueParamsModal";

const base = { estoque_min: 10, estoque_emergencia: 1, estoque_critico_min: 2, estoque_critico_max: 3, estoque_alerta_min: 4, estoque_alerta_max: 5, estoque_ideal: 6 };
// Fora de ordem de propósito: o modal ordena A, AB, B, O com + antes de −.
const PARAMS: EstoqueParamDto[] = [
  { id_param: 8, grupoabo: "O", fatorrh: "N", ...base },
  { id_param: 1, grupoabo: "A", fatorrh: "P", ...base },
  { id_param: 4, grupoabo: "AB", fatorrh: "N", ...base },
  { id_param: 2, grupoabo: "A", fatorrh: "N", ...base },
  { id_param: 5, grupoabo: "B", fatorrh: "P", ...base },
  { id_param: 3, grupoabo: "AB", fatorrh: "P", ...base },
  { id_param: 7, grupoabo: "O", fatorrh: "P", ...base },
  { id_param: 6, grupoabo: "B", fatorrh: "N", ...base },
];
const NEG = "−"; // o modal usa o sinal de menos tipográfico

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const onSaved = vi.fn();
const onOpenChange = vi.fn();
const renderModal = (open = true) => render(<EstoqueParamsModal open={open} onOpenChange={onOpenChange} onSaved={onSaved} />);
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, v: string) => fireEvent.change(input(label), { target: { value: v } });
const saveBtn = () => screen.getByRole("button", { name: /Salvar alterações|Salvando/ });
const loaded = () => screen.findByLabelText("Ideal — A+");

beforeEach(() => {
  svc.getParams.mockReset().mockResolvedValue(PARAMS);
  svc.patchParam.mockReset().mockImplementation(async (id: number, body: Partial<EstoqueParamDto>) => ({ ...PARAMS.find((p) => p.id_param === id)!, ...body }));
  onSaved.mockReset();
  onOpenChange.mockReset();
});
afterEach(cleanup);

describe("EstoqueParamsModal: carga", () => {
  it("renderiza tabela com 8 linhas ordenadas (A+, A−, AB+, AB−, B+, B−, O+, O−) e 7 campos por linha", async () => {
    renderModal();
    await loaded();
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(9); // cabeçalho + 8
    const tipos = rows.slice(1).map((r) => within(r).getByRole("rowheader").textContent?.trim());
    expect(tipos).toEqual(["A+", `A${NEG}`, "AB+", `AB${NEG}`, "B+", `B${NEG}`, "O+", `O${NEG}`]);
    expect(screen.getAllByRole("spinbutton")).toHaveLength(56);
    expect(input(`Emergência — O${NEG}`).value).toBe("1");
    expect(svc.getParams).toHaveBeenCalledTimes(1);
  });

  it("fechado não busca parâmetros", () => {
    renderModal(false);
    expect(svc.getParams).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("mostra skeleton (aria-busy) enquanto carrega", async () => {
    const d = deferred<EstoqueParamDto[]>();
    svc.getParams.mockReturnValue(d.promise);
    renderModal();
    expect(screen.getByLabelText("Carregando parâmetros")).toHaveAttribute("aria-busy", "true");
    expect(saveBtn()).toBeDisabled();
    d.resolve(PARAMS);
    await loaded();
    expect(screen.queryByLabelText("Carregando parâmetros")).not.toBeInTheDocument();
  });

  it("erro de carga exibe alerta e 'Tentar novamente' refaz o GET", async () => {
    svc.getParams.mockRejectedValueOnce(new Error("Hemovida indisponível"));
    renderModal();
    expect(await screen.findByRole("alert")).toHaveTextContent("Hemovida indisponível");
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await loaded();
    expect(svc.getParams).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lista vazia mostra estado vazio e não permite salvar", async () => {
    svc.getParams.mockResolvedValue([]);
    renderModal();
    expect(await screen.findByText("Nenhum parâmetro cadastrado")).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });
});

describe("EstoqueParamsModal: edição e salvamento", () => {
  it("sem alterações o botão Salvar fica desabilitado", async () => {
    renderModal();
    await loaded();
    expect(saveBtn()).toBeDisabled();
    expect(screen.getByText("Nenhuma alteração")).toBeInTheDocument();
  });

  it("voltar ao valor original não conta como alteração", async () => {
    renderModal();
    await loaded();
    type("Ideal — A+", "9");
    expect(saveBtn()).toBeEnabled();
    type("Ideal — A+", "6");
    expect(saveBtn()).toBeDisabled();
  });

  it("editar e salvar envia PATCH só com os campos alterados da linha certa, chama onSaved e fecha", async () => {
    renderModal();
    await loaded();
    type("Ideal — A+", "50");
    type("Mín — A+", "12");
    expect(screen.getByText("1 tipo alterado")).toBeInTheDocument();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(svc.patchParam).toHaveBeenCalledTimes(1);
    expect(svc.patchParam).toHaveBeenCalledWith(1, { estoque_ideal: 50, estoque_min: 12 });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("aceita decimal e envia number (não string)", async () => {
    renderModal();
    await loaded();
    type(`Alerta máx — B${NEG}`, "5.75");
    fireEvent.click(saveBtn());
    await waitFor(() => expect(svc.patchParam).toHaveBeenCalledWith(6, { estoque_alerta_max: 5.75 }));
  });

  it("várias linhas alteradas => um PATCH por linha", async () => {
    renderModal();
    await loaded();
    type("Ideal — A+", "7");
    type(`Ideal — O${NEG}`, "8");
    fireEvent.click(saveBtn());
    await waitFor(() => expect(svc.patchParam).toHaveBeenCalledTimes(2));
    expect(svc.patchParam).toHaveBeenCalledWith(1, { estoque_ideal: 7 });
    expect(svc.patchParam).toHaveBeenCalledWith(8, { estoque_ideal: 8 });
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  });

  it("loading enquanto salva: 'Salvando…', aria-busy, inputs e Cancelar desabilitados", async () => {
    const d = deferred<EstoqueParamDto>();
    svc.patchParam.mockReturnValue(d.promise);
    renderModal();
    await loaded();
    type("Ideal — A+", "50");
    fireEvent.click(saveBtn());
    await waitFor(() => expect(saveBtn()).toHaveTextContent("Salvando…"));
    expect(saveBtn()).toBeDisabled();
    expect(saveBtn()).toHaveAttribute("aria-busy", "true");
    expect(input("Ideal — A+")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    // duplo clique durante o save não dispara segundo PATCH
    fireEvent.click(saveBtn());
    expect(svc.patchParam).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();

    d.resolve({ ...PARAMS[1], estoque_ideal: 50 });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});

describe("EstoqueParamsModal: validação", () => {
  it("ordem invertida exibe mensagem, marca os dois campos e bloqueia o save", async () => {
    renderModal();
    await loaded();
    type("Emergência — A+", "2.5");
    expect(screen.getByText("Emergência (2.5) deve ser menor ou igual a Crítico mín (2)")).toBeInTheDocument();
    expect(input("Emergência — A+")).toHaveAttribute("aria-invalid", "true");
    expect(input("Crítico mín — A+")).toHaveAttribute("aria-invalid", "true");
    expect(input("Crítico máx — A+")).not.toHaveAttribute("aria-invalid");
    expect(input("Emergência — A+")).toHaveAccessibleDescription(/deve ser menor ou igual/);
    expect(screen.getByText("1 linha precisa de correção")).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
    fireEvent.submit(document.getElementById("estoque-params-form")!);
    expect(svc.patchParam).not.toHaveBeenCalled();
  });

  it.each([
    ["Crítico máx", "Alerta mín", "Crítico máx — A+", "4.5"],
    ["Alerta mín", "Alerta máx", "Alerta mín — A+", "5.5"],
    ["Alerta máx", "Ideal", "Alerta máx — A+", "7"],
  ])("par %s > %s também é barrado", async (prev, cur, label, v) => {
    renderModal();
    await loaded();
    type(label, v);
    expect(screen.getByText(new RegExp(`^${prev} \\(${v}\\) deve ser menor ou igual a ${cur}`))).toBeInTheDocument();
    expect(saveBtn()).toBeDisabled();
  });

  it("valores iguais entre faixas são permitidos", async () => {
    renderModal();
    await loaded();
    type("Emergência — A+", "2");
    expect(screen.queryByText(/deve ser menor ou igual/)).not.toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
  });

  it("estoque_min fora da cadeia: maior que o ideal é aceito", async () => {
    renderModal();
    await loaded();
    type("Mín — A+", "999");
    expect(screen.queryByText(/deve ser menor ou igual/)).not.toBeInTheDocument();
    expect(saveBtn()).toBeEnabled();
  });

  it.each([["vazio", ""], ["negativo", "-1"]])("campo %s => 'informe um número' e save bloqueado", async (_l, v) => {
    renderModal();
    await loaded();
    type("Ideal — A+", v);
    expect(screen.getByText("Ideal: informe um número maior ou igual a 0")).toBeInTheDocument();
    expect(input("Ideal — A+")).toHaveAttribute("aria-invalid", "true");
    expect(saveBtn()).toBeDisabled();
  });

  it("linha inválida bloqueia o save mesmo com outra linha válida alterada", async () => {
    renderModal();
    await loaded();
    type("Ideal — B+", "9");
    type("Ideal — A+", "");
    expect(saveBtn()).toBeDisabled();
  });
});

describe("EstoqueParamsModal: erro do servidor", () => {
  it("erro no PATCH exibe mensagem inline com o tipo, mantém o modal aberto e o rascunho", async () => {
    svc.patchParam.mockRejectedValue(new Error("emergencia deve ser menor ou igual a critico"));
    renderModal();
    await loaded();
    type("Ideal — A+", "50");
    fireEvent.click(saveBtn());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível salvar 1 tipo. A+: emergencia deve ser menor ou igual a critico");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(input("Ideal — A+").value).toBe("50");
    expect(saveBtn()).toBeEnabled(); // pode tentar de novo
  });

  it("erro não-Error usa mensagem genérica", async () => {
    svc.patchParam.mockRejectedValue("boom");
    renderModal();
    await loaded();
    type("Ideal — A+", "50");
    fireEvent.click(saveBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent("A+: erro ao salvar");
  });

  it("falha parcial: linha salva vira base, a que falhou fica; ao descartar, onSaved ainda é chamado", async () => {
    svc.patchParam.mockImplementation(async (id: number, body: Partial<EstoqueParamDto>) => {
      if (id === 8) throw new Error("timeout");
      return { ...PARAMS.find((p) => p.id_param === id)!, ...body };
    });
    renderModal();
    await loaded();
    type("Ideal — A+", "7");
    type(`Ideal — O${NEG}`, "8");
    fireEvent.click(saveBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent(`Não foi possível salvar 1 tipo. O${NEG}: timeout`);
    expect(screen.getByText("1 tipo alterado")).toBeInTheDocument(); // só O− continua sujo
    expect(onSaved).not.toHaveBeenCalled();

    // retry só reenvia a linha que falhou
    svc.patchParam.mockClear();
    fireEvent.click(saveBtn());
    await waitFor(() => expect(svc.patchParam).toHaveBeenCalledTimes(1));
    expect(svc.patchParam).toHaveBeenCalledWith(8, { estoque_ideal: 8 });

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Descartar alterações" }));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("várias falhas: mensagem no plural", async () => {
    svc.patchParam.mockRejectedValue(new Error("x"));
    renderModal();
    await loaded();
    type("Ideal — A+", "7");
    type("Ideal — B+", "7");
    fireEvent.click(saveBtn());
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar 2 tipos");
  });
});

describe("EstoqueParamsModal: fechar com alterações", () => {
  it("Cancelar sem alterações fecha direto sem onSaved", async () => {
    renderModal();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("Cancelar com alterações pede confirmação; 'Continuar editando' mantém; 'Descartar' fecha sem salvar", async () => {
    renderModal();
    await loaded();
    type("Ideal — A+", "50");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("Há alterações não salvas. Descartar?")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Continuar editando" }));
    expect(screen.queryByText("Há alterações não salvas. Descartar?")).not.toBeInTheDocument();
    expect(input("Ideal — A+").value).toBe("50");

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Descartar alterações" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).not.toHaveBeenCalled();
    expect(svc.patchParam).not.toHaveBeenCalled();
  });
});
