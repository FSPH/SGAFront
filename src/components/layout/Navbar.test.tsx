import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

const nav = vi.hoisted(() => ({ perms: [] as unknown[], cached: true, sync: undefined as undefined | (() => Promise<unknown>), name: "Mestre Silva" }));
vi.mock("@/utils/storage", () => ({ readKey: vi.fn(() => (nav.cached ? nav.perms : [])) }));
vi.mock("@/utils/authPermissions", () => ({ syncPermissions: vi.fn(() => (nav.sync ? nav.sync() : Promise.resolve(nav.perms))) }));
const logout = vi.hoisted(() => vi.fn());
vi.mock("@/utils/authHelpers", () => ({ logoutRedirect: logout, getUserFullName: () => nav.name }));
vi.mock("@/asssets/logos/logo-sga.png", () => ({ default: "logo.png" }));

import { Navbar } from "./Navbar";

beforeEach(() => { nav.cached = true; nav.sync = undefined; nav.name = "Mestre Silva"; window.localStorage.clear(); });
afterEach(() => { cleanup(); nav.perms = []; vi.clearAllMocks(); });

const renderAt = (path: string, perms: unknown[]) => {
  nav.perms = perms;
  return render(<MemoryRouter initialEntries={[path]}><Navbar /></MemoryRouter>);
};

const desktop = () => within(screen.getByRole("navigation", { name: "Menu principal" }));
const openDrawer = () => fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));

describe("Navbar - itens por permissão (Captação)", () => {
  it("gestão vê os sete itens da Captação (e a Recepção, que o nível libera) e marca o atual com aria-current", () => {
    renderAt("/captacao/atendimento", ["/captacao"]);
    const links = desktop().getAllByRole("link").map((l) => l.textContent);
    expect(links).toEqual(["Recepção", "Agendados do dia", "Agendas", "Campanhas", "Parceiros", "Página de agendamento", "Tipos de ação", "Convocação", "Estoque sanguíneo"]);
    expect(desktop().getByRole("link", { name: "Agendados do dia" })).toHaveAttribute("aria-current", "page");
    expect(desktop().getByRole("link", { name: "Agendas" })).not.toHaveAttribute("aria-current");
    expect(desktop().queryByRole("link", { name: "Administração" })).not.toBeInTheDocument();
  });

  it("Campanhas fica ativo em qualquer tela da campanha; Agendas em /captacao/agendas/nova", () => {
    renderAt("/captacao/campanhas/3/agenda/nova", ["/captacao"]);
    expect(desktop().getByRole("link", { name: "Campanhas" })).toHaveAttribute("aria-current", "page");
    expect(desktop().getByRole("link", { name: "Campanhas" })).toHaveAttribute("href", "/captacao/campanhas");
    expect(desktop().getByRole("link", { name: "Agendas" })).not.toHaveAttribute("aria-current");
    cleanup();
    renderAt("/captacao/agendas/nova", ["/captacao"]);
    expect(desktop().getByRole("link", { name: "Agendas" })).toHaveAttribute("aria-current", "page");
  });

  it("atendimento só vê Agendados do dia; aliases de gestão veem todos", () => {
    renderAt("/captacao/atendimento", ["/captacao/atendimento"]);
    expect(desktop().getByRole("link", { name: "Agendados do dia" })).toBeInTheDocument();
    expect(desktop().queryByRole("link", { name: "Agendas" })).not.toBeInTheDocument();
    expect(desktop().queryByRole("link", { name: "Campanhas" })).not.toBeInTheDocument();
    expect(desktop().queryByRole("link", { name: "Parceiros" })).not.toBeInTheDocument();
    expect(desktop().queryByRole("link", { name: "Tipos de ação" })).not.toBeInTheDocument();
    cleanup();
    renderAt("/captacao/campanhas", ["/capitacao"]);
    expect(desktop().getByRole("link", { name: "Campanhas" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao/campanhas", ["/administrador"]);
    expect(desktop().getByRole("link", { name: "Campanhas" })).toBeInTheDocument();
    cleanup();
    renderAt("/captacao/atendimento", ["/capitacao/atendimento"]);
    expect(desktop().getByRole("link", { name: "Agendados do dia" })).toBeInTheDocument();
    expect(desktop().queryByRole("link", { name: "Agendas" })).not.toBeInTheDocument();
  });

  it("sem permissão da Captação não mostra o grupo", () => {
    renderAt("/", ["/operator"]);
    expect(desktop().queryByText("Captação")).not.toBeInTheDocument();
    expect(desktop().getByRole("link", { name: "Atendimento" })).toHaveAttribute("href", "/operator");
  });
});

describe("Navbar - grupos e rótulos do protótipo", () => {
  it("administrador vê todos os grupos e telas, com os nomes do protótipo e nas rotas próprias", () => {
    renderAt("/", ["/admin"]);
    const groups = ["Acompanhamento", "Captação", "Cadastros", "Dispositivos e sistema"];
    groups.forEach((g) => expect(desktop().getByText(g)).toBeInTheDocument());
    const expected: Record<string, string> = {
      "Fluxo de senhas": "/admin/fluxo", "Histórico": "/admin/historico", "Analytics": "/admin/analytics",
      "Unidades": "/admin/unidades", "Serviços": "/admin/servicos", "Fluxos de atendimento": "/admin/fluxos",
      "Salas e guichês": "/admin/salas", "Prioridades": "/admin/prioridades",
      "Totens": "/admin/totens", "Painéis de TV": "/admin/paineis", "Configurações": "/admin/configuracoes",
    };
    for (const [label, href] of Object.entries(expected)) {
      expect(desktop().getByRole("link", { name: label })).toHaveAttribute("href", href);
    }
    expect(desktop().queryByRole("link", { name: "Administração" })).not.toBeInTheDocument();
  });

  it("ordem dos itens igual à do protótipo", () => {
    renderAt("/", ["/admin"]);
    expect(desktop().getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Recepção",
      "Fluxo de senhas", "Histórico", "Analytics",
      "Agendados do dia", "Agendas", "Campanhas", "Parceiros", "Página de agendamento", "Tipos de ação", "Convocação", "Estoque sanguíneo",
      "Unidades", "Salas e guichês", "Serviços", "Fluxos de atendimento", "Prioridades",
      "Totens", "Painéis de TV", "Configurações", "Notificações do Sistema",
    ]);
  });

  it("fluxo e fluxos são itens diferentes: o ativo é por segmento da rota", () => {
    renderAt("/admin/fluxos", ["/admin"]);
    expect(desktop().getByRole("link", { name: "Fluxos de atendimento" })).toHaveAttribute("aria-current", "page");
    expect(desktop().getByRole("link", { name: "Fluxo de senhas" })).not.toHaveAttribute("aria-current");
    cleanup();
    renderAt("/admin/fluxo", ["/admin"]);
    expect(desktop().getByRole("link", { name: "Fluxo de senhas" })).toHaveAttribute("aria-current", "page");
    expect(desktop().getByRole("link", { name: "Fluxos de atendimento" })).not.toHaveAttribute("aria-current");
  });

  it("sem permissão de administrador esconde Acompanhamento, Cadastros e Dispositivos", () => {
    renderAt("/", ["/operator"]);
    ["Acompanhamento", "Captação", "Cadastros", "Dispositivos e sistema"].forEach((g) => expect(desktop().queryByText(g)).not.toBeInTheDocument());
  });

  it("ordem do primeiro grupo: Painel, Atendimento, Recepção", () => {
    renderAt("/", ["/quick-access", "/operator", "/recepcao"]);
    expect(desktop().getAllByRole("link").map((l) => l.textContent)).toEqual(["Painel", "Atendimento", "Recepção"]);
  });
});

describe("Navbar - usuário", () => {
  it("cartão com iniciais, nome e perfil; sair chama o logout (desktop e drawer)", () => {
    renderAt("/", ["/admin"]);
    expect(screen.getByText("MS")).toBeInTheDocument();
    expect(screen.getByText("Mestre Silva")).toBeInTheDocument();
    expect(screen.getByText("Administrador")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sair" }));
    openDrawer();
    fireEvent.click(screen.getAllByRole("button", { name: "Sair" })[1]);
    expect(logout).toHaveBeenCalledTimes(2);
  });

  it("perfil Operador e nome ausente usam valores padrão", () => {
    nav.name = "";
    renderAt("/", ["/operator"]);
    expect(screen.getByText("Operador")).toBeInTheDocument();
    expect(screen.getByText("Usuário")).toBeInTheDocument();
    expect(screen.getByText("U")).toBeInTheDocument();
  });

  it("nome de uma palavra gera uma inicial", () => {
    nav.name = "Maria";
    renderAt("/", ["/operator"]);
    expect(screen.getByText("M")).toBeInTheDocument();
  });
});

describe("Navbar - menu mobile", () => {
  it("abre, lista os mesmos itens, fecha ao navegar e fecha pelo overlay e pelo botão", () => {
    renderAt("/captacao/agendas", ["/captacao"]);
    openDrawer();
    expect(screen.getByText("Menu")).toBeInTheDocument();
    const mobile = within(screen.getByRole("navigation", { name: "Menu principal (celular)" }));
    expect(mobile.getAllByRole("link").map((l) => l.textContent)).toEqual(["Recepção", "Agendados do dia", "Agendas", "Campanhas", "Parceiros", "Página de agendamento", "Tipos de ação", "Convocação", "Estoque sanguíneo"]);
    fireEvent.click(mobile.getByRole("link", { name: "Parceiros" }));
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();

    openDrawer();
    fireEvent.click(screen.getByText("Menu").closest(".fixed.inset-0") as HTMLElement);
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();
    openDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Fechar menu" }));
    expect(screen.queryByText("Menu")).not.toBeInTheDocument();
  });
});

describe("Navbar - carregamento das permissões", () => {
  it("sem permissões em cache sincroniza com o barramento; falha só avisa e não quebra", async () => {
    nav.cached = false;
    nav.sync = async () => ["/captacao"];
    renderAt("/captacao/agendas", ["/captacao"]);
    expect(await desktop().findByRole("link", { name: "Agendas" })).toBeInTheDocument();
    cleanup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    nav.sync = async () => { throw new Error("offline"); };
    renderAt("/captacao/agendas", []);
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(desktop().queryByRole("link", { name: "Agendas" })).not.toBeInTheDocument();
    warn.mockRestore();
  });

  it("com permissões ainda não carregadas não mostra itens protegidos", () => {
    nav.cached = false;
    nav.sync = () => new Promise(() => {});
    renderAt("/", ["/captacao"]);
    expect(screen.queryByRole("link", { name: "Agendas" })).not.toBeInTheDocument();
  });
});

describe("Navbar - Recepção", () => {
  it("fica entre Atendimento e o fim do primeiro grupo, apontando para /recepcao", () => {
    renderAt("/", ["/operator", "/recepcao"]);
    expect(desktop().getByRole("link", { name: "Recepção" })).toHaveAttribute("href", "/recepcao");
  });

  it("aparece com a permissão própria ou com atendimento/gestão; não para outros perfis", () => {
    renderAt("/", ["/recepcao"]);
    expect(desktop().getByRole("link", { name: "Recepção" })).toBeInTheDocument();
    cleanup();
    renderAt("/", ["/captacao/atendimento"]);
    expect(desktop().getByRole("link", { name: "Recepção" })).toBeInTheDocument();
    cleanup();
    renderAt("/", ["/operator"]);
    expect(desktop().queryByRole("link", { name: "Recepção" })).not.toBeInTheDocument();
  });

  it("também aparece no menu mobile", () => {
    renderAt("/recepcao", ["/recepcao"]);
    openDrawer();
    expect(screen.getAllByRole("link", { name: "Recepção" })).toHaveLength(2);
  });
});

describe("Navbar - recolher e grupos", () => {
  it("recolher mostra só ícones (com nome acessível), reserva a largura menor e lembra no navegador", () => {
    renderAt("/captacao/atendimento", ["/admin"]);
    expect(screen.getByRole("button", { name: "Recolher menu" })).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Recolher menu" }));
    expect(screen.getByRole("button", { name: "Expandir menu" })).toHaveAttribute("aria-expanded", "false");
    const link = desktop().getByRole("link", { name: "Agendados do dia" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link.textContent).toBe("");
    expect(desktop().queryByText("Captação")).not.toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue("--sidebar-w")).toBe("4.75rem");
    expect(JSON.parse(window.localStorage.getItem("sga.menu") as string).recolhido).toBe(true);
    cleanup();
    renderAt("/", ["/admin"]);
    expect(screen.getByRole("button", { name: "Expandir menu" })).toBeInTheDocument();
  });

  it("expandir de novo volta à largura cheia", () => {
    window.localStorage.setItem("sga.menu", JSON.stringify({ recolhido: true, fechados: {} }));
    renderAt("/", ["/admin"]);
    fireEvent.click(screen.getByRole("button", { name: "Expandir menu" }));
    expect(document.documentElement.style.getPropertyValue("--sidebar-w")).toBe("15rem");
    expect(desktop().getByText("Cadastros")).toBeInTheDocument();
  });

  it("grupo com rótulo fecha e abre; o estado é salvo; grupo com a tela atual mostra o ponto quando fechado", () => {
    renderAt("/admin/unidades", ["/admin"]);
    const header = desktop().getByRole("button", { name: /Cadastros/ });
    expect(header).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(desktop().queryByRole("link", { name: "Unidades" })).not.toBeInTheDocument();
    expect(header.querySelector(".bg-primary")).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem("sga.menu") as string).fechados).toEqual({ Cadastros: true });
    fireEvent.click(header);
    expect(desktop().getByRole("link", { name: "Unidades" })).toBeInTheDocument();
  });

  it("estado salvo com grupo fechado é respeitado ao abrir; o primeiro grupo (sem rótulo) nunca fecha", () => {
    window.localStorage.setItem("sga.menu", JSON.stringify({ recolhido: false, fechados: { Acompanhamento: true } }));
    renderAt("/", ["/admin", "/operator"]);
    expect(desktop().queryByRole("link", { name: "Analytics" })).not.toBeInTheDocument();
    expect(desktop().getByRole("link", { name: "Atendimento" })).toBeInTheDocument();
  });

  it("outra aba do navegador que muda o menu sincroniza esta", () => {
    renderAt("/", ["/admin"]);
    window.localStorage.setItem("sga.menu", JSON.stringify({ recolhido: true, fechados: {} }));
    fireEvent(window, new StorageEvent("storage", { key: "sga.menu" }));
    expect(screen.getByRole("button", { name: "Expandir menu" })).toBeInTheDocument();
  });
});
