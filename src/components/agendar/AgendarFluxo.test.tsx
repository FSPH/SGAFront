import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { getAgenda: vi.fn(), getAvailability: vi.fn(), book: vi.fn(), getConvocacaoPrefill: vi.fn() },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "") }));
vi.mock("./TurnstileWidget", () => ({
  TurnstileWidget: ({ onToken, resetSignal, error }: { onToken: (t: string | null) => void; resetSignal: number; error?: string }) => (
    <div data-testid="turnstile" data-reset={resetSignal}>
      <button type="button" onClick={() => onToken("tok-123")}>Resolver captcha</button>
      {error && <p>{error}</p>}
    </div>
  ),
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { turnstileSiteKey } from "./turnstileConfig";
import { AgendarFluxo } from "./AgendarFluxo";
import { makeAppointment, makeBooking, makePublicAgenda, TOKEN } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);
const siteKey = vi.mocked(turnstileSiteKey);

const availability = {
  timezone: "America/Sao_Paulo", from: "2026-11-10", to: "2026-12-10",
  days: [
    {
      date: "2026-11-12",
      slots: [
        { start: "2026-11-12T12:00:00.000Z", end: "2026-11-12T12:30:00.000Z", time: "09:00", remaining: 2, capacity: 5 },
        { start: "2026-11-12T12:30:00.000Z", end: "2026-11-12T13:00:00.000Z", time: "09:30", remaining: 9, capacity: 10 },
        { start: "2026-11-12T13:00:00.000Z", end: "2026-11-12T13:30:00.000Z", time: "10:00", remaining: 0, capacity: 10 },
      ],
    },
  ],
};

const renderFlow = () => render(<MemoryRouter><AgendarFluxo slug="doacao-centro" /></MemoryRouter>);

async function pickSlot(time = "09:30") {
  fireEvent.click(await screen.findByRole("button", { name: /12 de novembro/ }));
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${time}`) }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
  await screen.findByRole("heading", { name: "Seus dados" });
}

const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
const acceptPrivacy = () => fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
  siteKey.mockReturnValue("");
  svc.getAgenda.mockResolvedValue(makePublicAgenda());
  svc.getAvailability.mockResolvedValue(availability);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("AgendarFluxo: campanha da agenda", () => {
  it("mostra nome, período e texto público da campanha quando a agenda pertence a uma", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({
      campaign: { name: "Mutirão de Verão", publicText: "Venha doar sangue!", startsOn: "2026-11-01", endsOn: "2026-11-30" },
    }));
    renderFlow();
    const block = await screen.findByRole("region", { name: "Campanha" });
    expect(block).toHaveTextContent("Mutirão de Verão");
    expect(block).toHaveTextContent("Campanha de 01/11/2026 a 30/11/2026");
    expect(block).toHaveTextContent("Venha doar sangue!");
  });

  it("campanha sem texto público mostra só nome e período; agenda avulsa não mostra bloco", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ campaign: { name: "Coleta Norte", publicText: null, startsOn: "2026-11-01", endsOn: "2026-11-30" } }));
    renderFlow();
    expect(await screen.findByRole("region", { name: "Campanha" })).toHaveTextContent("Coleta Norte");
    cleanup();
    svc.getAgenda.mockResolvedValue(makePublicAgenda());
    renderFlow();
    await screen.findByRole("button", { name: /12 de novembro/ });
    expect(screen.queryByRole("region", { name: "Campanha" })).not.toBeInTheDocument();
  });
});

describe("AgendarFluxo: perguntas da campanha", () => {
  const campaignQuestions = {
    metas: [
      { id: 1, text: "Qual seu tipo sanguíneo?", type: "LISTA" as const, required: true, options: [{ id: 10, label: "O-" }, { id: 11, label: "A+" }] },
      { id: 3, text: "É a sua primeira doação?", type: "SIM_NAO" as const, required: false, options: [{ id: 30, label: "Sim" }, { id: 31, label: "Não" }] },
    ],
    situacoes: [{ id: 5, text: "Já doou plaquetas?" }],
  };
  const withQuestions = () => svc.getAgenda.mockResolvedValue(makePublicAgenda({ campaignQuestions, confirmation: "NOTIFY_ONLY" }));
  const radio = (group: string, name: string) =>
    within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name });

  it("renderiza a seção com obrigatórias marcadas e situações como Sim/Não", async () => {
    withQuestions();
    renderFlow();
    await pickSlot();
    expect(screen.getByRole("heading", { name: "Perguntas da campanha" })).toBeInTheDocument();
    expect(screen.getByText("As marcadas com * são obrigatórias.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Qual seu tipo sanguíneo\?/ })).toHaveTextContent("Qual seu tipo sanguíneo? *");
    expect(screen.getByRole("group", { name: /primeira doação/ })).not.toHaveTextContent("*");
    expect(radio("Qual seu tipo sanguíneo?", "O-")).toBeInTheDocument();
    expect(radio("Já doou plaquetas?", "Sim")).toBeInTheDocument();
    expect(radio("Já doou plaquetas?", "Não")).toBeInTheDocument();
  });

  it("meta obrigatória sem resposta bloqueia o envio, sinaliza o campo e foca a pergunta", async () => {
    withQuestions();
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText("Resposta obrigatória")).toBeInTheDocument();
    expect(svc.book).not.toHaveBeenCalled();
    expect(radio("Qual seu tipo sanguíneo?", "O-")).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(radio("Qual seu tipo sanguíneo?", "O-")).toHaveFocus());
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    expect(screen.queryByText("Resposta obrigatória")).not.toBeInTheDocument();
  });

  it("envia campaignAnswers: meta -> opção e situação Sim/Não; sem escolha na situação não envia a chave", async () => {
    withQuestions();
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "A+"));
    fireEvent.click(radio("É a sua primeira doação?", "Não"));
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].campaignAnswers).toEqual({ metas: { "1": 11, "3": 31 }, situacoes: {} });
  });

  it("situação marcada Sim envia true; Não envia false", async () => {
    withQuestions();
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    fireEvent.click(radio("Já doou plaquetas?", "Sim"));
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].campaignAnswers).toEqual({ metas: { "1": 10 }, situacoes: { "5": true } });
    cleanup();
    svc.book.mockClear();
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    fireEvent.click(radio("Já doou plaquetas?", "Sim"));
    fireEvent.click(radio("Já doou plaquetas?", "Não"));
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].campaignAnswers?.situacoes).toEqual({ "5": false });
  });

  it("400 com campaign_meta_<id> / campaign_situacao_<id> marca a pergunta correspondente", async () => {
    withQuestions();
    svc.book.mockRejectedValue(new ApiError("x", 400, "VALIDATION_ERROR", { campaign_meta_1: "Opção inválida", campaign_situacao_5: "Pergunta inválida" }));
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    submit();
    expect(await screen.findByText("Opção inválida")).toBeInTheDocument();
    expect(screen.getByText("Pergunta inválida")).toBeInTheDocument();
    expect(radio("Qual seu tipo sanguíneo?", "O-")).toHaveAttribute("aria-invalid", "true");
    expect(radio("Já doou plaquetas?", "Sim")).toHaveAttribute("aria-invalid", "true");
  });

  it("409 AGENDA_CHANGED recarrega a agenda: pergunta removida some e a opção velha não é reenviada", async () => {
    withQuestions();
    svc.book.mockRejectedValueOnce(new ApiError("x", 409, "AGENDA_CHANGED"));
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    svc.getAgenda.mockResolvedValue(makePublicAgenda({
      confirmation: "NOTIFY_ONLY",
      campaignQuestions: { metas: [{ ...campaignQuestions.metas[0], options: [{ id: 11, label: "A+" }] }], situacoes: [] },
    }));
    submit();
    expect(await screen.findByText(/agenda foi atualizada/)).toBeInTheDocument();
    expect(svc.getAgenda).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("radio", { name: "O-" })).not.toBeInTheDocument());
    submit();
    expect(await screen.findByText("Resposta obrigatória")).toBeInTheDocument();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "A+"));
    svc.book.mockResolvedValue(makeBooking());
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[1][1].campaignAnswers).toEqual({ metas: { "1": 11 }, situacoes: {} });
  });

  it("opcionais: texto 'Responder é opcional' e 'Prefiro não informar' (obrigatória não tem); escolher e limpar não envia a chave", async () => {
    withQuestions();
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    expect(within(screen.getByRole("group", { name: /Qual seu tipo sanguíneo/ })).queryByText("Responder é opcional")).not.toBeInTheDocument();
    expect(within(screen.getByRole("radiogroup", { name: "Qual seu tipo sanguíneo?" })).queryByRole("radio", { name: "Prefiro não informar" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: /primeira doação/ })).getByText("Responder é opcional")).toBeInTheDocument();
    expect(screen.getAllByText("Responder é opcional")).toHaveLength(2);
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "A+"));
    fireEvent.click(radio("É a sua primeira doação?", "Não"));
    fireEvent.click(radio("É a sua primeira doação?", "Prefiro não informar"));
    expect(radio("É a sua primeira doação?", "Prefiro não informar")).toBeChecked();
    expect(radio("É a sua primeira doação?", "Não")).not.toBeChecked();
    fireEvent.click(radio("Já doou plaquetas?", "Sim"));
    fireEvent.click(radio("Já doou plaquetas?", "Prefiro não informar"));
    expect(radio("Já doou plaquetas?", "Sim")).not.toBeChecked();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].campaignAnswers).toEqual({ metas: { "1": 11 }, situacoes: {} });
  });

  it("escolher uma opção depois de 'Prefiro não informar' desmarca o 'Prefiro'", async () => {
    withQuestions();
    renderFlow();
    await pickSlot();
    fireEvent.click(radio("Já doou plaquetas?", "Prefiro não informar"));
    fireEvent.click(radio("Já doou plaquetas?", "Não"));
    expect(radio("Já doou plaquetas?", "Prefiro não informar")).not.toBeChecked();
    expect(radio("Já doou plaquetas?", "Não")).toBeChecked();
  });

  it("com perguntas da campanha e requiresHealthConsent: mostra o texto, exige o aceite e envia healthConsent:true; 400 mostra a mensagem", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ campaignQuestions, confirmation: "NOTIFY_ONLY", requiresHealthConsent: true, healthConsentText: "Autorizo o uso agregado dos dados de saúde." }));
    svc.book.mockRejectedValueOnce(new ApiError("x", 400, "VALIDATION_ERROR", { healthConsent: "Consentimento de saúde obrigatório" }));
    renderFlow();
    await pickSlot();
    expect(screen.getByText(/Autorizo o uso agregado dos dados de saúde/)).toBeInTheDocument();
    await fillValid();
    fireEvent.click(radio("Qual seu tipo sanguíneo?", "O-"));
    submit();
    expect(await screen.findByText("É necessário consentir com o uso dos dados de saúde")).toBeInTheDocument();
    expect(svc.book).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /dados de saúde/ }));
    submit();
    expect(await screen.findByText("Consentimento de saúde obrigatório")).toBeInTheDocument();
    svc.book.mockResolvedValue(makeBooking());
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[1][1].healthConsent).toBe(true);
  });

  it("sem campaignQuestions: não mostra a seção nem envia campaignAnswers", async () => {
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    expect(screen.queryByRole("heading", { name: "Perguntas da campanha" })).not.toBeInTheDocument();
    await fillValid();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1]).not.toHaveProperty("campaignAnswers");
  });
});

describe("AgendarFluxo: data e horário", () => {
  it("só dias com vaga são clicáveis; cada horário mostra 'N de M vagas' e esgotados somem", async () => {
    renderFlow();
    expect(await screen.findByRole("button", { name: /12 de novembro/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /11 de novembro.*sem horários/ })).toBeDisabled();
    expect(svc.getAvailability).toHaveBeenCalledWith("doacao-centro", "2026-11-10", "2026-12-10", undefined);
    fireEvent.click(screen.getByRole("button", { name: /12 de novembro/ }));
    expect(await screen.findByRole("button", { name: "09:00, 2 de 5 vagas" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "09:30, 9 de 10 vagas" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /10:00/ })).not.toBeInTheDocument();
    expect(screen.getByText("2 de 5 vagas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continuar/ })).toBeDisabled();
  });

  it("agenda inexistente mostra estado amigável com link para a lista", async () => {
    svc.getAgenda.mockRejectedValue(new ApiError("não encontrada", 404, "NOT_FOUND"));
    renderFlow();
    expect(await screen.findByText("Agenda não encontrada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver agendas/ })).toHaveAttribute("href", "/agendar");
  });

  it("erro de disponibilidade tem tentar novamente", async () => {
    svc.getAvailability.mockRejectedValueOnce(new ApiError("x", 500));
    renderFlow();
    expect(await screen.findByText(/indisponível no momento/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("button", { name: /12 de novembro/ })).toBeEnabled();
  });

  it("janela de 31 dias: navega para os próximos dias dentro de maxAdvanceDays", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ maxAdvanceDays: 60 }));
    renderFlow();
    await screen.findByRole("button", { name: /12 de novembro/ });
    expect(svc.getAvailability).toHaveBeenLastCalledWith("doacao-centro", "2026-11-10", "2026-12-10", undefined);
    fireEvent.click(screen.getByRole("button", { name: "Próximos dias" }));
    await waitFor(() => expect(svc.getAvailability).toHaveBeenLastCalledWith("doacao-centro", "2026-12-11", "2027-01-09", undefined));
  });
});

describe("AgendarFluxo: formulário por política", () => {
  it("e-mail OFF: não pede e-mail; CPF e telefone conforme requiredFields", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({
      fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED", phone: "OPTIONAL" }, confirmation: "NOTIFY_ONLY",
    }));
    renderFlow();
    await pickSlot();
    expect(screen.queryByLabelText(/E-mail/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/CPF/)).toBeRequired();
    expect(screen.getByLabelText(/Telefone/)).not.toBeRequired();
    expect(screen.queryByLabelText(/Data de nascimento/)).not.toBeInTheDocument();
  });

  it("máscara de CPF e telefone", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ fields: { name: "REQUIRED", email: "REQUIRED", cpf: "REQUIRED", phone: "REQUIRED" } }));
    renderFlow();
    await pickSlot();
    type(/CPF/, "52998224725");
    type(/Telefone/, "11912345678");
    expect(screen.getByLabelText(/CPF/)).toHaveValue("529.982.247-25");
    expect(screen.getByLabelText(/Telefone/)).toHaveValue("(11) 91234-5678");
  });

  it("não envia com campos inválidos e aponta os erros", async () => {
    renderFlow();
    await pickSlot();
    submit();
    expect(await screen.findByText("Informe seu nome completo")).toBeInTheDocument();
    expect(screen.getByText("Informe seu e-mail")).toBeInTheDocument();
    expect(screen.getByText("É necessário aceitar o aviso de privacidade")).toBeInTheDocument();
    expect(svc.book).not.toHaveBeenCalled();
  });

  it("consentimento mostra o texto e a versão; menor exige a autorização do responsável", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({
      acceptsMinors: true, minAge: 16, guardianConsentText: "Eu, responsável, autorizo.",
      fields: { name: "REQUIRED", email: "REQUIRED", birthDate: "REQUIRED" },
      requiresHealthConsent: true, healthConsentText: "Autorizo dados de saúde.",
    }));
    renderFlow();
    await pickSlot();
    expect(screen.getByText(/Aviso de privacidade: usamos seus dados/)).toBeInTheDocument();
    expect(screen.getByText(/\(versão G-3\)/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /responsável legal/ })).not.toBeInTheDocument();
    type(/Data de nascimento/, "2009-06-01");
    expect(screen.getByRole("checkbox", { name: /responsável legal/ })).toBeInTheDocument();
    type(/Nome completo/, "Joana Souza");
    type(/E-mail/, "joana@exemplo.com");
    acceptPrivacy();
    fireEvent.click(screen.getByRole("checkbox", { name: /dados de saúde/ }));
    submit();
    expect(await screen.findByText(/Menor de 18 anos/)).toBeInTheDocument();
    expect(svc.book).not.toHaveBeenCalled();
  });

  it("questionário: renderiza os tipos e envia as respostas tipadas", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({
      requiresHealthConsent: true, healthConsentText: "Saúde",
      questionario: {
        version: 1, title: "Triagem rápida",
        perguntas: [
          { key: "jejum", text: "Está em jejum?", type: "BOOLEAN", required: true, opcoes: [] },
          { key: "peso", text: "Peso (kg)", type: "NUMBER", required: true, opcoes: [] },
          { key: "tipo", text: "Tipo sanguíneo", type: "SINGLE_CHOICE", required: false, opcoes: [{ value: "a", label: "A" }, { value: "b", label: "B" }] },
          { key: "sint", text: "Sintomas", type: "MULTI_CHOICE", required: false, opcoes: [{ value: "tosse", label: "Tosse" }, { value: "febre", label: "Febre" }] },
          { key: "obs", text: "Observações", type: "TEXT", required: false, opcoes: [] },
        ],
      },
    }));
    svc.book.mockResolvedValue(makeBooking({ appointment: makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true }), nextStep: "CHECK_EMAIL", emailStatus: "PENDING", manageToken: undefined }));
    renderFlow();
    await pickSlot();
    expect(screen.getByText("Triagem rápida")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Sim" }));
    type(/Peso/, "72");
    fireEvent.click(screen.getByRole("checkbox", { name: "Tosse" }));
    type(/Nome completo/, "Joana Souza");
    type(/E-mail/, "joana@exemplo.com");
    acceptPrivacy();
    fireEvent.click(screen.getByRole("checkbox", { name: /dados de saúde/ }));
    submit();
    await screen.findByText("Verifique seu e-mail");
    const body = svc.book.mock.calls[0][1];
    expect(body.answers).toEqual({ jejum: true, peso: 72, sint: ["tosse"] });
    expect(body.healthConsent).toBe(true);
  });
});

async function fillValid() {
  type(/Nome completo/, "Joana Souza");
  type(/E-mail/, "joana@exemplo.com");
  acceptPrivacy();
}

describe("AgendarFluxo: envio e resposta", () => {
  it("EMAIL_CONFIRM: pede para verificar o e-mail, sem código na tela, e limpa os dados do formulário", async () => {
    svc.book.mockResolvedValue(makeBooking({
      appointment: makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true, confirmExpiresAt: "2026-11-12T12:30:00.000Z" }),
      nextStep: "CHECK_EMAIL", emailStatus: "PENDING", manageToken: undefined,
    }));
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText("Verifique seu e-mail")).toBeInTheDocument();
    expect(screen.queryByTestId("manage-token")).not.toBeInTheDocument();
    expect(svc.book).toHaveBeenCalledWith("doacao-centro", expect.objectContaining({
      slotStart: "2026-11-12T12:30:00.000Z",
      donor: { name: "Joana Souza", email: "joana@exemplo.com" },
      consent: true,
      consentVersion: "G-3",
    }), undefined);
    expect(screen.queryByText("joana@exemplo.com")).not.toBeInTheDocument();
  });

  it("BOOKED: mostra o comprovante com o código", async () => {
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED" }, confirmation: "NOTIFY_ONLY" }));
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    type(/Nome completo/, "Joana Souza");
    type(/CPF/, "52998224725");
    acceptPrivacy();
    submit();
    expect(await screen.findByTestId("manage-token")).toHaveTextContent(TOKEN);
    expect(svc.book.mock.calls[0][1].donor).toEqual({ name: "Joana Souza", cpf: "52998224725" });
  });

  it("honeypot preenchido por um robô é enviado em `contact_ref`", async () => {
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.change(document.getElementById("donor-contact-ref")!, { target: { value: "http://spam.example" } });
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].contact_ref).toBe("http://spam.example");
  });

  it("o honeypot é invisível para leitores de tela e fora da tabulação", async () => {
    renderFlow();
    await pickSlot();
    const hp = document.getElementById("donor-contact-ref")!;
    expect(hp).toHaveAttribute("tabindex", "-1");
    expect(hp.closest("[aria-hidden='true']")).not.toBeNull();
  });
});

describe("AgendarFluxo: CAPTCHA", () => {
  beforeEach(() => {
    siteKey.mockReturnValue("site-key");
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ requiresCaptcha: true, confirmation: "NOTIFY_ONLY" }));
  });

  it("bloqueia o envio sem token e envia o captchaToken depois de resolvido", async () => {
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText("Confirme que você não é um robô")).toBeInTheDocument();
    expect(svc.book).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].captchaToken).toBe("tok-123");
  });

  it("CAPTCHA_FAILED reseta o widget e mantém os dados", async () => {
    svc.book.mockRejectedValue(new ApiError("Verificação inválida", 403, "CAPTCHA_FAILED"));
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    expect(screen.getByTestId("turnstile")).toHaveAttribute("data-reset", "0");
    submit();
    expect(await screen.findByText(/verificação de segurança/i)).toBeInTheDocument();
    expect(screen.getByTestId("turnstile")).toHaveAttribute("data-reset", "1");
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("Joana Souza");
  });

  it("503 CAPTCHA_UNAVAILABLE mostra mensagem amigável", async () => {
    svc.book.mockRejectedValue(new ApiError("Provider down", 503, "CAPTCHA_UNAVAILABLE"));
    renderFlow();
    await pickSlot();
    await fillValid();
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    submit();
    const alert = await screen.findByText(/indisponível no momento. Tente novamente em alguns minutos/);
    expect(alert).toBeInTheDocument();
    expect(screen.queryByText("Provider down")).not.toBeInTheDocument();
  });

  it("sem site key em dev avisa e não bloqueia (o back decide)", async () => {
    siteKey.mockReturnValue("");
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1]).not.toHaveProperty("captchaToken");
  });
});

describe("AgendarFluxo: erros do envio", () => {
  it("CONSENT_OUTDATED recarrega a agenda, desmarca o aceite e pede novo aceite", async () => {
    svc.book.mockRejectedValue(new ApiError("desatualizado", 409, "CONSENT_OUTDATED"));
    renderFlow();
    await pickSlot();
    await fillValid();
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ consentVersion: "G-4", privacyNotice: "Novo aviso de privacidade." }));
    submit();
    expect(await screen.findByText(/aviso de privacidade foi atualizado/)).toBeInTheDocument();
    expect(svc.getAgenda).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Novo aviso de privacidade.")).toBeInTheDocument();
    expect(screen.getByText(/\(versão G-4\)/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /aceito o aviso/ })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("Joana Souza");
    // nova tentativa já usa a versão nova
    svc.book.mockResolvedValue(makeBooking());
    acceptPrivacy();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[1][1].consentVersion).toBe("G-4");
  });

  it("429 mostra o tempo de espera", async () => {
    svc.book.mockRejectedValue(new ApiError("x", 429, "RATE_LIMITED", undefined, 120));
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText(/Aguarde 2 minutos/)).toBeInTheDocument();
  });

  it("409 ALREADY_BOOKED tem mensagem clara", async () => {
    svc.book.mockRejectedValue(new ApiError("x", 409, "ALREADY_BOOKED"));
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText(/Já existe um agendamento ativo seu para este dia/)).toBeInTheDocument();
  });

  it("horário esgotado volta à escolha e recarrega a disponibilidade", async () => {
    svc.book.mockRejectedValue(new ApiError("x", 409, "SLOT_FULL"));
    renderFlow();
    await pickSlot();
    await fillValid();
    const calls = svc.getAvailability.mock.calls.length;
    submit();
    expect(await screen.findByText(/horário acabou de esgotar/)).toBeInTheDocument();
    expect(screen.getByText("Escolha o dia")).toBeInTheDocument();
    await waitFor(() => expect(svc.getAvailability.mock.calls.length).toBe(calls + 1));
  });

  it("400 com fields marca os campos", async () => {
    svc.book.mockRejectedValue(new ApiError("x", 400, "VALIDATION_ERROR", { "donor.email": "E-mail já usado em outro cadastro" }));
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText("E-mail já usado em outro cadastro")).toBeInTheDocument();
    expect(screen.getByLabelText(/E-mail/)).toHaveAttribute("aria-invalid", "true");
  });

  it("AGENDA_CHANGED recarrega a agenda", async () => {
    svc.book.mockRejectedValue(new ApiError("x", 409, "AGENDA_CHANGED"));
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    expect(await screen.findByText(/agenda foi atualizada/)).toBeInTheDocument();
    expect(svc.getAgenda).toHaveBeenCalledTimes(2);
  });
});

describe("AgendarFluxo: link da convocação por WhatsApp (cv)", () => {
  const CV = "C".repeat(43);
  const agendaComCampos = () => makePublicAgenda({
    fields: { name: "REQUIRED", email: "REQUIRED", phone: "OPTIONAL", birthDate: "OPTIONAL" },
  });
  const renderComToken = () => render(<MemoryRouter><AgendarFluxo slug="doacao-centro" convocacaoToken={CV} /></MemoryRouter>);

  it("pré-preenche nome, telefone e nascimento (editáveis) e envia o convocacaoToken no POST", async () => {
    svc.getAgenda.mockResolvedValue(agendaComCampos());
    svc.getConvocacaoPrefill.mockResolvedValue({
      agendaSlug: "doacao-centro", prefill: { name: "Ana Souza", phone: "5579999887766", birthDate: "1990-01-02" },
    });
    svc.book.mockResolvedValue(makeBooking());
    renderComToken();
    await pickSlot();
    expect(svc.getConvocacaoPrefill).toHaveBeenCalledWith(CV);
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("Ana Souza");
    expect(screen.getByLabelText(/Telefone/)).toHaveValue("(79) 99988-7766");
    expect(screen.getByLabelText(/Data de nascimento/)).toHaveValue("1990-01-02");
    // continua editável pelo doador
    expect(screen.getByLabelText(/Nome completo/)).not.toHaveAttribute("readonly");
    type(/Nome completo/, "Ana Souza Lima");
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("Ana Souza Lima");
    type(/E-mail/, "ana@exemplo.com");
    acceptPrivacy();
    submit();
    await screen.findByText("Agendamento realizado");
    const body = svc.book.mock.calls[0][1];
    expect(body.convocacaoToken).toBe(CV);
    expect(body.donor).toEqual({ name: "Ana Souza Lima", email: "ana@exemplo.com", phone: "79999887766", birthDate: "1990-01-02" });
  });

  it("campos que a agenda não pede não são pré-preenchidos", async () => {
    svc.getConvocacaoPrefill.mockResolvedValue({
      agendaSlug: "doacao-centro", prefill: { name: "Ana Souza", phone: "5579999887766", birthDate: "1990-01-02" },
    });
    renderComToken();
    await pickSlot();
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("Ana Souza");
    expect(screen.queryByLabelText(/Telefone/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Data de nascimento/)).not.toBeInTheDocument();
  });

  it("404 LINK_INVALIDO: segue com o formulário vazio, sem aviso, e o POST ainda leva o token (o back ignora)", async () => {
    svc.getAgenda.mockResolvedValue(agendaComCampos());
    svc.getConvocacaoPrefill.mockRejectedValue(new ApiError("Link inválido ou expirado", 404, "LINK_INVALIDO"));
    svc.book.mockResolvedValue(makeBooking());
    renderComToken();
    await pickSlot();
    await waitFor(() => expect(svc.getConvocacaoPrefill).toHaveBeenCalled());
    expect(screen.getByLabelText(/Nome completo/)).toHaveValue("");
    expect(screen.getByLabelText(/Telefone/)).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Link inválido/)).not.toBeInTheDocument();
    await fillValid();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.book.mock.calls[0][1].convocacaoToken).toBe(CV);
  });

  it("sem cv: não consulta o prefill e o POST não leva convocacaoToken", async () => {
    svc.book.mockResolvedValue(makeBooking());
    renderFlow();
    await pickSlot();
    await fillValid();
    submit();
    await screen.findByText("Agendamento realizado");
    expect(svc.getConvocacaoPrefill).not.toHaveBeenCalled();
    expect(svc.book.mock.calls[0][1]).not.toHaveProperty("convocacaoToken");
  });
});
