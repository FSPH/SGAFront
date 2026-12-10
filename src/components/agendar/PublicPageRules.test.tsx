import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: {
    listAgendas: vi.fn(), getFilters: vi.fn(), getPage: vi.fn(),
    getAppointment: vi.fn(), confirm: vi.fn(), cancel: vi.fn(), erase: vi.fn(), getAgenda: vi.fn(), requestCode: vi.fn(), verifyCode: vi.fn(), eraseProfile: vi.fn(),
  },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "site") }));
vi.mock("./TurnstileWidget", () => ({ TurnstileWidget: () => <span /> }));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { DEFAULT_PUBLIC_PAGE, type PublicBookingPage } from "@/shared/captacaoPagina";
import { AgendarLista } from "./AgendarLista";
import { Comprovante } from "./Comprovante";
import { ConsultaAgendamento } from "./ConsultaAgendamento";
import { PublicPageProvider } from "./PublicPageContext";
import { PublicShell } from "./PublicShell";
import { DEFAULT_PARAMS, storeParams } from "./embedMode";
import { makeAppointment, makeBooking, makePublicAgenda, TOKEN } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);
/** Simula estar dentro de um iframe cujo pai é `parentUrl` ("" = não dá para saber quem é). */
function framed(parentUrl: string) {
  Object.defineProperty(window, "top", { value: {}, configurable: true });
  vi.spyOn(document, "referrer", "get").mockReturnValue(parentUrl);
}
const withPage = (o: Partial<PublicBookingPage> = {}) => svc.getPage.mockResolvedValue({ ...DEFAULT_PUBLIC_PAGE, ...o });
const item = (slug: string, category?: { name: string; description: string | null; campaign: boolean }) => ({
  slug, name: `Agenda ${slug}`, description: null, unit: { id: 1, name: "Hemocentro" }, service: { id: 10, name: "Doação" }, ...(category ? { category } : {}),
});

beforeEach(() => {
  svc.getFilters.mockResolvedValue({ services: [{ id: 10, name: "Doação" }], units: [{ id: 1, name: "Hemocentro" }] });
  svc.getAgenda.mockResolvedValue(makePublicAgenda());
  withPage();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); Object.defineProperty(window, "top", { value: window, configurable: true }); });

const lista = (path = "/agendar?servico=10") => render(<MemoryRouter initialEntries={[path]}><PublicPageProvider><AgendarLista /></PublicPageProvider></MemoryRouter>);

describe("AgendarLista: categorias e página configurada", () => {
  it("agrupa por tipo de ação (campanhas antes do atendimento regular) e filtra pelas categorias", async () => {
    svc.listAgendas.mockResolvedValue({ nextCursor: null, agendas: [
      item("reg", { name: "Atendimento regular", description: "Permanentes.", campaign: false }),
      item("mut", { name: "Mutirão", description: "Poucos dias.", campaign: true }),
    ] });
    lista();
    const mut = await screen.findByRole("list", { name: "Agendas: Mutirão" });
    const reg = screen.getByRole("list", { name: "Agendas: Atendimento regular" });
    expect(mut.compareDocumentPosition(reg) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Campanha")).toBeInTheDocument();
    expect(screen.getByText("Permanente")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /^Mutirão/ }));
    expect(screen.queryByRole("list", { name: "Agendas: Atendimento regular" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /^Todas/ }));
    expect(screen.getByRole("list", { name: "Agendas: Atendimento regular" })).toBeInTheDocument();
  });

  it("uma categoria só: lista simples, sem chips", async () => {
    svc.listAgendas.mockResolvedValue({ nextCursor: null, agendas: [item("a", { name: "Atendimento regular", description: null, campaign: false })] });
    lista();
    expect(await screen.findByRole("list", { name: "Agendas disponíveis" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Categoria" })).not.toBeInTheDocument();
  });

  it("sem agenda aberta mostra a mensagem configurada", async () => {
    withPage({ emptyMessage: "Volte na segunda-feira." });
    svc.listAgendas.mockResolvedValue({ nextCursor: null, agendas: [] });
    lista();
    expect(await screen.findByText("Nenhuma agenda aberta no momento")).toBeInTheDocument();
    expect(await screen.findByText("Volte na segunda-feira.")).toBeInTheDocument();
  });

  it("página fora do ar: aviso no lugar das agendas", async () => {
    withPage({ published: false });
    svc.listAgendas.mockResolvedValue({ nextCursor: null, agendas: [] });
    lista();
    expect(await screen.findByText("Agendamento temporariamente indisponível")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Agendas disponíveis" })).not.toBeInTheDocument();
  });
});

describe("PublicShell: título, logo e nome vêm da página", () => {
  it("usa o título e o cabeçalho configurados", async () => {
    withPage({ title: "Doe sangue em Sergipe", subtitle: "Escolha com calma.", headerName: "FSPH · Agendamento", logoUrl: "https://x.se.gov.br/l.png" });
    render(<MemoryRouter><PublicShell><span>conteúdo</span></PublicShell></MemoryRouter>);
    expect(await screen.findByRole("heading", { level: 1, name: "Doe sangue em Sergipe" })).toBeInTheDocument();
    expect(screen.getByText("FSPH · Agendamento")).toBeInTheDocument();
    expect(screen.getByText("Escolha com calma.")).toBeInTheDocument();
    expect(document.querySelector("header img")).toHaveAttribute("src", "https://x.se.gov.br/l.png");
  });

  it("no iframe de um site autorizado: compacto, sem cabeçalho/rodapé e com a cor do código", async () => {
    framed("https://www.fsph.se.gov.br/servicos");
    storeParams({ ...DEFAULT_PARAMS, color: "#0F766E", header: false });
    withPage({ embed: { domains: ["www.fsph.se.gov.br"], events: true } });
    render(<MemoryRouter><PublicShell title="T"><span>conteúdo</span></PublicShell></MemoryRouter>);
    expect(await screen.findByRole("heading", { level: 1, name: "T" })).toBeInTheDocument();
    expect(document.querySelector("header")).toBeNull();
    expect(document.querySelector("footer")).toBeNull();
    expect((document.querySelector("h1")!.closest("[style]") as HTMLElement).style.getPropertyValue("--pub-color")).toBe("#0F766E");
  });

  it("no iframe de um site NÃO autorizado (ou sem saber quem incorpora): recusa e não mostra o conteúdo", async () => {
    framed("https://outro-site.com/x");
    withPage({ embed: { domains: ["www.fsph.se.gov.br"], events: true } });
    render(<MemoryRouter><PublicShell title="T"><span>segredo</span></PublicShell></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent(/não está autorizado/);
    expect(screen.queryByText("segredo")).not.toBeInTheDocument();
    cleanup();
    framed("");
    render(<MemoryRouter><PublicShell title="T"><span>segredo</span></PublicShell></MemoryRouter>);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("fora de iframe nada muda (a página normal abre sem checar sites)", async () => {
    render(<MemoryRouter><PublicShell title="T"><span>aberto</span></PublicShell></MemoryRouter>);
    expect(await screen.findByText("aberto")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Consultar meu agendamento" })).toHaveAttribute("href", "/agendar/consultar");
  });
});

describe("regras da página na consulta e no comprovante", () => {
  it("cancelar pelo código desligado: o botão some e o aviso aparece", async () => {
    withPage({ rules: { saveData: true, recover: true, cancel: false } });
    svc.getAppointment.mockResolvedValue(makeAppointment());
    render(<MemoryRouter><PublicPageProvider><ConsultaAgendamento token={TOKEN} /></PublicPageProvider></MemoryRouter>);
    expect(await screen.findByText("Doação Centro")).toBeInTheDocument();
    expect(await screen.findByText(/O cancelamento pelo código está desligado/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar agendamento/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Excluir meus dados/ })).toBeEnabled(); // direito do titular segue
  });

  it("cancelar ligado (padrão): o botão existe", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    render(<MemoryRouter><PublicPageProvider><ConsultaAgendamento token={TOKEN} /></PublicPageProvider></MemoryRouter>);
    expect(await screen.findByRole("button", { name: /Cancelar agendamento/ })).toBeEnabled();
  });

  it("o comprovante mostra a mensagem configurada", async () => {
    withPage({ receiptMessage: "Leve um documento com foto." });
    render(<MemoryRouter><PublicPageProvider><Comprovante response={makeBooking()} /></PublicPageProvider></MemoryRouter>);
    expect(await screen.findByText("Leve um documento com foto.")).toBeInTheDocument();
  });
});
