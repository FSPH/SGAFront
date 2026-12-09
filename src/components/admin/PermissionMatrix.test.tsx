import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { PermissionMatrix } from "./PermissionMatrix";
import { computeAccess, flattenCatalog, allEntries } from "./permissionMatrixLogic";
import { catalogoPermissoesSchema } from "@/shared/identidade";

afterEach(cleanup);

const groups = flattenCatalog(catalogoPermissoesSchema.parse({
  modulos: [{ modulo: "cadastros", permissoes: [
    { key: "cadastros.salas.ler", descricao: "Ver salas", implica: [] },
    { key: "cadastros.salas.escrever", descricao: "Editar salas", implica: ["cadastros.salas.ler"] },
    { key: "cadastros.unidades.ler", descricao: "Ver unidades", implica: [], concedivel: false },
  ] }],
}));

describe("PermissionMatrix (set)", () => {
  it("marcar escrever marca ler, mostra contador e a implícita fica travada", () => {
    const onChange = vi.fn();
    const { rerender } = render(<PermissionMatrix mode="set" label="Permissões" groups={groups} value={[]} onChange={onChange} />);
    expect(screen.getByRole("status")).toHaveTextContent("0 de 3 selecionadas");
    fireEvent.click(screen.getByRole("checkbox", { name: /Editar salas/ }));
    expect(onChange).toHaveBeenCalledWith(["cadastros.salas.escrever", "cadastros.salas.ler"]);
    rerender(<PermissionMatrix mode="set" label="Permissões" groups={groups} value={["cadastros.salas.escrever"]} onChange={onChange} />);
    expect(screen.getByRole("status")).toHaveTextContent("2 de 3 selecionadas");
    expect(screen.getByRole("checkbox", { name: /^Ver salas/ })).toBeDisabled();
  });

  it("permissão não concedível fica desabilitada com o motivo visível", () => {
    render(<PermissionMatrix mode="set" label="Permissões" groups={groups} value={[]} onChange={() => undefined} />);
    const box = screen.getByRole("checkbox", { name: /Ver unidades/ });
    expect(box).toBeDisabled();
    expect(box).toHaveTextContent(/não pode conceder/);
  });

  it("busca filtra e 'marcar módulo' liga só o concedível", () => {
    const onChange = vi.fn();
    render(<PermissionMatrix mode="set" label="Permissões" groups={groups} value={[]} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Buscar permissão"), { target: { value: "unidades" } });
    expect(screen.queryByRole("checkbox", { name: /^Ver salas/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Buscar permissão"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Marcar módulo cadastros" }));
    expect(onChange).toHaveBeenCalledWith(["cadastros.salas.escrever", "cadastros.salas.ler"]);
  });
});

describe("PermissionMatrix (override)", () => {
  it("mostra a permissão efetiva e troca herdado/permitir/negar", () => {
    const onChange = vi.fn();
    const access = computeAccess({ entries: allEntries(groups), rolePermissions: ["cadastros.salas.ler"], grants: [], denies: [], teto: null, isEmpresaAdmin: false });
    render(<PermissionMatrix mode="override" label="Individuais" groups={groups} grants={[]} denies={[]} access={access} onChange={onChange} />);
    const row = screen.getByRole("group", { name: "Ver salas" });
    expect(row).toHaveTextContent("Efetiva: sim");
    fireEvent.click(within(row).getByRole("radio", { name: "Negar" }));
    expect(onChange).toHaveBeenCalledWith({ grants: [], denies: ["cadastros.salas.ler"] });
    const blocked = screen.getByRole("group", { name: "Ver unidades" });
    expect(within(blocked).getByRole("radio", { name: "Permitir" })).toBeDisabled();
    expect(within(blocked).getByRole("radio", { name: "Negar" })).not.toBeDisabled();
  });
});
