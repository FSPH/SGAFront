import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { getAgenda: vi.fn(), getAvailability: vi.fn(), book: vi.fn() },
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

describe("AgendarFluxo: data e horário", () => {
  it("só dias com vaga são clicáveis; cada horário mostra 'N de M vagas' e esgotados somem", async () => {
    renderFlow();
    expect(await screen.findByRole("button", { name: /12 de novembro/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /11 de novembro.*sem horários/ })).toBeDisabled();
    expect(svc.getAvailability).toHaveBeenCalledWith("doacao-centro", "2026-11-10", "2026-12-10");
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
    expect(svc.getAvailability).toHaveBeenLastCalledWith("doacao-centro", "2026-11-10", "2026-12-10");
    fireEvent.click(screen.getByRole("button", { name: "Próximos dias" }));
    await waitFor(() => expect(svc.getAvailability).toHaveBeenLastCalledWith("doacao-centro", "2026-12-11", "2027-01-09"));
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
    }));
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
