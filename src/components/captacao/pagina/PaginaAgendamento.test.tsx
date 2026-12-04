import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/components/captacao/useCaptacaoCatalog", () => ({
  useCaptacaoCatalog: () => ({
    loading: false, error: null, units: [{ id: 1, name: "HEMOSE" }],
    services: [
      { id: 10, name: "Doação de sangue", prefix: "DS", color: "#2563EB", unit_id: 1, is_active: 1 },
      { id: 11, name: "Cadastro", prefix: "CD", color: "#0EA5E9", unit_id: 1, is_active: 1 },
    ],
  }),
}));
vi.mock("@/services/captacaoService", () => ({ captacaoService: { getBookingPage: vi.fn(), updateBookingPage: vi.fn(), listAgendas: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { PaginaAgendamento } from "./PaginaAgendamento";

const page = (o: object = {}) => ({
  published: true, title: "Agende seu atendimento", subtitle: "Escolha o serviço.", headerName: "FSPH", logoUrl: null, servicesMode: "all", serviceIds: [],
  allowSaveData: true, allowRecover: true, allowCancel: true, emptyMessage: "Volte em breve.", receiptMessage: "", embedDomains: ["www.fsph.se.gov.br"], embedEvents: true,
  updatedAt: null, confirmTtlMinutes: 30, ...o,
});
const agendas = [
  { id: 1, slug: "doacao-hemose", name: "HEMOSE diário", serviceId: 10, status: "ACTIVE" },
  { id: 2, slug: "rascunho", name: "Rascunho", serviceId: 11, status: "DRAFT" },
];
const view = async () => { render(<MemoryRouter><PaginaAgendamento /></MemoryRouter>); await screen.findByRole("heading", { level: 1, name: "Página de agendamento" }); await screen.findByText("Link público"); };

beforeEach(() => {
  vi.mocked(captacaoService.getBookingPage).mockResolvedValue(page() as never);
  vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas as never);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("PaginaAgendamento", () => {
  it("abre em Aparência com a prévia só dos serviços que têm agenda aberta", async () => {
    await view();
    expect(screen.getByText("No ar")).toBeInTheDocument();
    expect(screen.getByLabelText("Título da página *")).toHaveValue("Agende seu atendimento");
    const preview = screen.getByRole("complementary", { name: "Prévia da página" });
    expect(within(preview).getByText("Doação de sangue")).toBeInTheDocument();
    expect(within(preview).queryByText("Cadastro")).not.toBeInTheDocument(); // só rascunho
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeDisabled();
  });

  it("edita o título, salva o corpo inteiro e mostra a confirmação", async () => {
    vi.mocked(captacaoService.updateBookingPage).mockResolvedValue(page({ title: "Doe sangue" }) as never);
    await view();
    fireEvent.change(screen.getByLabelText("Título da página *"), { target: { value: "Doe sangue" } });
    expect(screen.getByText("Há alterações não salvas.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(captacaoService.updateBookingPage).toHaveBeenCalled());
    const sent = vi.mocked(captacaoService.updateBookingPage).mock.calls[0][0];
    expect(sent).toMatchObject({ title: "Doe sangue", published: true, servicesMode: "all", embedDomains: ["www.fsph.se.gov.br"] });
    expect(sent).not.toHaveProperty("confirmTtlMinutes");
    expect(await screen.findByRole("status")).toHaveTextContent("Alterações salvas.");
  });

  it("título curto não salva e fica na aba com o erro", async () => {
    await view();
    fireEvent.change(screen.getByLabelText("Título da página *"), { target: { value: "ab" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Informe o título da página.")).toBeInTheDocument();
    expect(captacaoService.updateBookingPage).not.toHaveBeenCalled();
  });

  it("Tirar do ar muda a situação (e vira 'Colocar no ar')", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Tirar do ar" }));
    expect(screen.getByText("Fora do ar")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Colocar no ar" })).toBeInTheDocument();
    expect(within(screen.getByRole("complementary", { name: "Prévia da página" })).getByText("A página está fora do ar.")).toBeInTheDocument();
  });

  it("Serviços exibidos: escolher serviços filtra a prévia e grava a lista", async () => {
    vi.mocked(captacaoService.updateBookingPage).mockResolvedValue(page() as never);
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "Serviços exibidos" }));
    expect(screen.getByText("1 agenda aberta")).toBeInTheDocument();
    expect(screen.getByText("Sem agenda aberta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Escolher serviços" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Exibir Doação de sangue" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(captacaoService.updateBookingPage).toHaveBeenCalledWith(expect.objectContaining({ servicesMode: "selected", serviceIds: [11] })));
  });

  it("Regras: as três regras mudam; confirmação e anti-robô são somente leitura", async () => {
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "Regras" }));
    fireEvent.click(screen.getByRole("switch", { name: "Permitir cancelar pelo código" }));
    expect(screen.getByRole("switch", { name: "Permitir cancelar pelo código" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("switch", { name: "Pedir confirmação por e-mail" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Verificação anti-robô" })).toBeDisabled();
    expect(screen.getByText("30 minutos")).toBeInTheDocument();
  });

  it("Textos: aponta para o consentimento global e edita as mensagens", async () => {
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "Textos" }));
    expect(screen.getByRole("link", { name: /Configurações › Consentimento da captação/ })).toHaveAttribute("href", "/admin/configuracoes");
    fireEvent.change(screen.getByLabelText("Mensagem no comprovante"), { target: { value: "Leve um documento." } });
    expect(screen.getByLabelText("Mensagem no comprovante")).toHaveValue("Leve um documento.");
  });

  it("Aparência: aplica uma logo por endereço https", async () => {
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Trocar logo" }));
    const dlgBtn = screen.getByRole("button", { name: "Aplicar logo" });
    expect(dlgBtn).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "Endereço (URL)" }));
    fireEvent.change(screen.getByLabelText("Endereço da imagem"), { target: { value: "http://x.com/l.png" } });
    expect(screen.getByText("Use um endereço seguro, começando com https://.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Endereço da imagem"), { target: { value: "https://x.se.gov.br/logo.png" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar logo" }));
    expect(screen.getByAltText("Logo atual")).toHaveAttribute("src", "https://x.se.gov.br/logo.png");
  });

  it("Incorporar: código muda com formato e cor; sites autorizados entram e saem; avisa sem site", async () => {
    vi.mocked(captacaoService.getBookingPage).mockResolvedValue(page({ embedDomains: [] }) as never);
    await view();
    fireEvent.click(screen.getByRole("tab", { name: "Incorporar" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Adicione pelo menos um site/);
    expect(screen.getByLabelText("Código gerado")).toHaveTextContent('data-formato="quadro"');
    fireEvent.click(screen.getByRole("radio", { name: /Botão flutuante/ }));
    expect(screen.getByLabelText("Código gerado")).toHaveTextContent('data-formato="flutuante"');
    fireEvent.click(screen.getByRole("radio", { name: "Roxo" }));
    expect(screen.getByLabelText("Código gerado")).toHaveTextContent('data-cor="#7C3AED"');

    fireEvent.change(screen.getByLabelText("Novo site autorizado"), { target: { value: "lixo" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Adicionar site" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Endereço inválido/);
    fireEvent.change(screen.getByLabelText("Novo site autorizado"), { target: { value: "WWW.Exemplo.se.gov.br" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Adicionar site" }));
    const list = screen.getByRole("list", { name: "Sites autorizados" });
    expect(within(list).getByText("www.exemplo.se.gov.br")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: "Remover www.exemplo.se.gov.br" }));
    expect(within(screen.getByRole("list", { name: "Sites autorizados" })).queryByText("www.exemplo.se.gov.br")).not.toBeInTheDocument();
  });

  it("copia o link público", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#\/agendar$/)));
    expect(await screen.findByText("Link copiado")).toBeInTheDocument();
  });

  it("erro 400 do servidor leva à aba do campo e mostra a mensagem", async () => {
    const { ApiError } = await import("@/lib/apiClient");
    vi.mocked(captacaoService.updateBookingPage).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { title: "Título já usado" }));
    await view();
    fireEvent.change(screen.getByLabelText("Título da página *"), { target: { value: "Outro título" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("Título já usado")).toBeInTheDocument();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });
});
