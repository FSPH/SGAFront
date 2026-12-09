import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/asssets/logos/logo-sga.png", () => ({ default: "logo.png" }));

import { Navbar } from "./Navbar";
import { applyMe } from "@/utils/localSession";

const setup = (usuario: Partial<{ isEmpresaAdmin: boolean; isSuperAdmin: boolean }>, permissoes: string[]) => {
  applyMe({ usuario: { id: 1, nome: "Maria Lima", email: "m@x.co", isEmpresaAdmin: false, isSuperAdmin: false, mustChangePassword: false, ...usuario }, empresa: usuario.isSuperAdmin ? null : { id: 1, nome: "Hemocentro Sul", slug: "sul" }, permissoes });
  render(<MemoryRouter initialEntries={["/"]}><Navbar /></MemoryRouter>);
  return within(screen.getByRole("navigation", { name: "Menu principal" })).getAllByRole("link").map((l) => l.textContent);
};

beforeEach(() => { sessionStorage.clear(); window.localStorage.clear(); vi.stubEnv("VITE_AUTH_MODE", "local"); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("Navbar - modo local (permissão nomeada)", () => {
  it("filtra o menu pelas permissões e mostra empresa e usuário", () => {
    const links = setup({}, ["app.acessar", "chamada.operar", "cadastros.unidades.ler"]);
    expect(links).toEqual(["Painel", "Atendimento", "Unidades"]);
    expect(screen.getAllByText("Maria Lima").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Hemocentro Sul").length).toBeGreaterThan(0);
  });

  it("super-admin só vê Plataforma", () => {
    expect(setup({ isSuperAdmin: true }, ["plataforma.empresas.gerir"])).toEqual(["Empresas", "Papéis das empresas", "Usuários das empresas"]);
    expect(screen.getAllByText("Super-admin").length).toBeGreaterThan(0);
  });

  it("Administração: Usuários e Papéis aparecem só com a permissão própria", () => {
    expect(setup({}, ["usuarios.gerir", "papeis.ler"])).toEqual(["Usuários", "Papéis"]);
    cleanup();
    expect(setup({}, ["usuarios.ler"])).toEqual(["Usuários"]);
  });
});
