import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const nav = vi.hoisted(() => ({ perms: [] as unknown[], cached: true, sync: undefined as undefined | (() => Promise<unknown>) }));
vi.mock("@/utils/storage", () => ({ readKey: vi.fn(() => (nav.cached ? nav.perms : [])) }));
vi.mock("@/utils/authPermissions", () => ({ syncPermissions: vi.fn(() => (nav.sync ? nav.sync() : Promise.resolve(nav.perms))) }));
const logout = vi.hoisted(() => vi.fn());
vi.mock("@/utils/authHelpers", () => ({ logoutRedirect: logout }));
vi.mock("@/asssets/logos/logo-sga.png", () => ({ default: "logo.png" }));

import { Navbar } from "./Navbar";

beforeEach(() => { nav.cached = true; nav.sync = undefined; });
afterEach(() => { cleanup(); nav.perms = []; vi.clearAllMocks(); });

const renderAt = (path: string, perms: unknown[]) => {
  nav.perms = perms;
  return render(<MemoryRouter initialEntries={[path]}><Navbar /></MemoryRouter>);
};

const openDrawer = () => fireEvent.click(document.querySelector("nav button") as HTMLElement);

describe("Navbar - Captação por nível", () => {
  it("gestão vê os dois subitens e marca o atual com aria-current", () => {
    renderAt("/captacao/atendimento", ["/captacao"]);
    expect(screen.getByRole("link", { name: "Captação" })).toHaveAttribute("href", "/captacao");
    expect(screen.getByRole("link", { name: "Criar agendamento" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Agendados do dia" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Administração" })).not.toBeInTheDocument();
  });

  it("gestão vê o subitem Campanhas (rota própria) e ele fica ativo em qualquer tela da campanha", () => {
    renderAt("/captacao/campanhas/3/agenda/nova", ["/captacao"]);
    const campanhas = screen.getByRole("link", { name: "Campanhas" });
    expect(campanhas).toHaveAttribute("href", "/captacao/campanhas");
    expect(campanhas).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Criar agendamento" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Agendados do dia" })).not.toHaveAttribute("aria-current");
    expect(within(screen.getByRole("list", { name: "Subitens de Captação" })).getAllByRole("link").map((l) => l.textContent))
      .toEqual(["Criar agendamento", "Campanhas", "Parceiros", "Agendados do dia"]);
  });

  it("atendimento NÃO vê Campanhas (só gestão); aliases de gestão veem", () => {
    renderAt("/captacao/atendimento", ["/captacao/atendimento"]);
    expect(screen.queryByRole("link", { name: "Campanhas" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Parceiros" })).not.toBeInTheDocument();
    cleanup();
    renderAt("/captacao/campanhas", ["/capitacao"]);
    expect(screen.getByRole("link", { name: "Campanhas" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao/campanhas", ["/administrador"]);
    expect(screen.getByRole("link", { name: "Campanhas" })).toBeInTheDocument();
  });

  it("menu mobile também lista Campanhas", () => {
    renderAt("/captacao/campanhas", ["/captacao"]);
    openDrawer();
    expect(screen.getAllByRole("link", { name: "Campanhas" })).toHaveLength(2);
  });

  it("atendimento só vê Agendados do dia e o item aponta direto para o atendimento", () => {
    renderAt("/captacao/atendimento", ["/captacao/atendimento"]);
    expect(screen.getByRole("link", { name: "Captação" })).toHaveAttribute("href", "/captacao/atendimento");
    expect(screen.getByRole("link", { name: "Agendados do dia" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Criar agendamento" })).not.toBeInTheDocument();
  });

  it("aliases /capitacao e /administrador dão gestão; /capitacao/atendimento dá atendimento; sem permissão não vê", () => {
    renderAt("/captacao/agendas", ["/capitacao"]);
    expect(screen.getByRole("link", { name: "Criar agendamento" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao/agendas", ["/administrador"]);
    expect(screen.getByRole("link", { name: "Criar agendamento" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao/atendimento", ["/capitacao/atendimento"]);
    expect(screen.queryByRole("link", { name: "Criar agendamento" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Agendados do dia" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao", ["/operator"]);
    expect(screen.queryByRole("link", { name: "Captação" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Painel do Operador" })).toBeInTheDocument();
  });

  it("recolhe os subitens fora do módulo", () => {
    renderAt("/admin", ["/captacao", "/admin"]);
    expect(screen.getByRole("link", { name: "Captação" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Subitens de Captação" })).not.toBeInTheDocument();
  });

  it("menu mobile: abre, expande os subitens, fecha ao navegar e fecha pelo overlay/botão", () => {
    renderAt("/captacao/agendas", ["/captacao"]);
    openDrawer();
    expect(screen.getAllByRole("list", { name: "Subitens de Captação" })).toHaveLength(2);
    expect(screen.getByText("Menu")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Agendados do dia" });
    fireEvent.click(links[links.length - 1]);
    expect(screen.getAllByRole("list", { name: "Subitens de Captação" })).toHaveLength(1);
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();

    openDrawer();
    fireEvent.click(screen.getByText("Menu").closest(".fixed.inset-0") as HTMLElement);
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();
    openDrawer();
    openDrawer();
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();
  });

  it("sair do sistema chama o logout (desktop e drawer)", () => {
    renderAt("/captacao/agendas", ["/captacao"]);
    fireEvent.click(screen.getByRole("button", { name: /Sair do Sistema/ }));
    openDrawer();
    fireEvent.click(screen.getAllByRole("button", { name: /Sair do Sistema/ })[1]);
    expect(logout).toHaveBeenCalledTimes(2);
  });

  it("sem permissões em cache sincroniza com o barramento; falha só avisa e não quebra", async () => {
    nav.cached = false;
    nav.sync = async () => ["/captacao"];
    renderAt("/captacao/agendas", ["/captacao"]);
    expect(await screen.findByRole("link", { name: "Captação" })).toBeInTheDocument();
    cleanup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    nav.sync = async () => { throw new Error("offline"); };
    renderAt("/captacao/agendas", []);
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: "Captação" })).not.toBeInTheDocument();
    warn.mockRestore();
  });

  it("com permissões ainda não carregadas não mostra itens protegidos", () => {
    nav.cached = false;
    nav.sync = () => new Promise(() => {});
    renderAt("/", ["/captacao"]);
    expect(screen.queryByRole("link", { name: "Captação" })).not.toBeInTheDocument();
  });
});

describe("Navbar - grupos", () => {
  it("agrupa os itens por seção e esconde seções sem itens permitidos", () => {
    renderAt("/", ["/operator", "/captacao", "/admin"]);
    expect(screen.getByText("Operação")).toBeInTheDocument();
    expect(screen.getByText("Captação", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Sistema")).toBeInTheDocument();
    cleanup();
    renderAt("/", ["/operator"]);
    expect(screen.getByText("Operação")).toBeInTheDocument();
    expect(screen.queryByText("Sistema")).not.toBeInTheDocument();
    expect(screen.queryByText("Captação", { selector: "span" })).not.toBeInTheDocument();
  });
});

describe("Navbar - Recepção", () => {
  it("fica entre Totem e Captação para quem tem os três", () => {
    renderAt("/", ["/totem-selection", "/recepcao", "/captacao"]);
    const labels = screen.getAllByRole("link").map((l) => l.textContent).filter((t) => ["Totem", "Recepção", "Captação"].includes(t ?? ""));
    expect(labels).toEqual(["Totem", "Recepção", "Captação"]);
    expect(screen.getByRole("link", { name: "Recepção" })).toHaveAttribute("href", "/recepcao");
  });

  it("aparece com a permissão própria ou com atendimento/gestão; não para outros perfis", () => {
    renderAt("/", ["/recepcao"]);
    expect(screen.getByRole("link", { name: "Recepção" })).toBeInTheDocument();
    cleanup();
    renderAt("/", ["/captacao/atendimento"]);
    expect(screen.getByRole("link", { name: "Recepção" })).toBeInTheDocument();
    cleanup();
    renderAt("/", ["/operator"]);
    expect(screen.queryByRole("link", { name: "Recepção" })).not.toBeInTheDocument();
  });

  it("também aparece no menu mobile", () => {
    renderAt("/recepcao", ["/recepcao"]);
    openDrawer();
    expect(screen.getAllByRole("link", { name: "Recepção" })).toHaveLength(2);
  });
});
