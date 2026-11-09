import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

/**
 * Ponta a ponta no front, com um "back" simulado e COM ESTADO no lugar do serviço HTTP:
 * agendar com "Guardar meus dados" -> confirmar o agendamento -> mais tarde pedir o código -> validar -> formulário
 * preenchido. As regras do back simulado espelham o contrato real (SGABack captacaoDonor.e2e.test.ts cobre o back
 * de verdade): só grava se `saveProfile === true` chegou no POST E o agendamento foi confirmado; código de 6
 * dígitos, uso único; falha = INVALID_CODE uniforme.
 */
const fake = vi.hoisted(() => ({
  booked: null as null | { saveProfile?: boolean; donor: Record<string, string> },
  profile: null as null | { cpf: string; email: string; name: string; phone: string | null; birthDate: string | null },
  code: null as string | null,
  codeUsed: false,
}));

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: {
    getAgenda: vi.fn(), getAvailability: vi.fn(), book: vi.fn(), getAppointment: vi.fn(), confirm: vi.fn(), cancel: vi.fn(), erase: vi.fn(),
    requestCode: vi.fn(), verifyCode: vi.fn(), eraseProfile: vi.fn(),
  },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "site") }));
vi.mock("./TurnstileWidget", () => ({
  TurnstileWidget: ({ onToken }: { onToken: (t: string | null) => void }) => (
    <button type="button" onClick={() => onToken("tok-1")}>Resolver captcha</button>
  ),
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { AgendarFluxo } from "./AgendarFluxo";
import { ConsultaAgendamento } from "./ConsultaAgendamento";
import { UNIFORM_SENT_MESSAGE } from "./DonorRecovery";
import { makeAppointment, makeBooking, makePublicAgenda, TOKEN } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);
const CPF = "52998224725";
const EMAIL = "joana@exemplo.com";

const availability = {
  timezone: "America/Sao_Paulo", from: "2026-11-10", to: "2026-12-10",
  days: [{ date: "2026-11-12", slots: [{ start: "2026-11-12T12:30:00.000Z", end: "2026-11-12T13:00:00.000Z", time: "09:30", remaining: 9, capacity: 10 }] }],
};
const agenda = makePublicAgenda({
  donorProfileEnabled: true, fields: { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL", phone: "OPTIONAL", birthDate: "OPTIONAL" },
});

const set = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value } });
const renderFlow = () => render(<MemoryRouter><AgendarFluxo slug="doacao-centro" /></MemoryRouter>);

async function pickSlot() {
  fireEvent.click(await screen.findByRole("button", { name: /12 de novembro/ }));
  fireEvent.click(await screen.findByRole("button", { name: /^09:30/ }));
  fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
  await screen.findByRole("heading", { name: "Seus dados" });
}

async function bookIt(save: boolean) {
  renderFlow();
  await pickSlot();
  set("donor-name", "Joana Souza");
  set("donor-email", EMAIL);
  set("donor-cpf", CPF);
  set("donor-phone", "11912345678");
  set("donor-birth", "1990-05-20");
  fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));
  if (save) fireEvent.click(screen.getByRole("checkbox", { name: /Guardar meus dados/ }));
  fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
  await waitFor(() => expect(svc.book).toHaveBeenCalledTimes(1));
  cleanup();
}

async function confirmIt() {
  render(<MemoryRouter><ConsultaAgendamento token={TOKEN} /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: /Confirmar agendamento/ }));
  await screen.findByText(/Agendamento confirmado!/);
  cleanup();
}

async function askCode() {
  renderFlow();
  await pickSlot();
  fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
  set("recover-cpf", CPF);
  set("recover-email", EMAIL);
  fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
  fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
  await screen.findByText(UNIFORM_SENT_MESSAGE);
}
const submitCode = (code: string) => {
  set("recover-code", code);
  fireEvent.click(screen.getByRole("button", { name: "Validar código" }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
  Object.assign(fake, { booked: null, profile: null, code: null, codeUsed: false });

  svc.getAgenda.mockResolvedValue(agenda);
  svc.getAvailability.mockResolvedValue(availability);
  svc.book.mockImplementation(async (_slug, input) => {
    fake.booked = input as never;
    return makeBooking({ nextStep: "CHECK_EMAIL", manageToken: undefined });
  });
  svc.getAppointment.mockResolvedValue(makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true, confirmExpiresAt: "2026-11-12T12:30:00.000Z" }));
  svc.confirm.mockImplementation(async () => {
    // E-mail verificado pelo clique: só agora o cadastro nasce, e só se a caixa foi marcada.
    if (fake.booked?.saveProfile === true) {
      const d = fake.booked.donor;
      fake.profile = { cpf: d.cpf, email: d.email, name: d.name, phone: d.phone ?? null, birthDate: d.birthDate ?? null };
    }
    return { appointment: makeAppointment(), alreadyConfirmed: false, emailStatus: "PENDING" as const };
  });
  // Resposta uniforme: sempre ok; o código só "existe" (no e-mail) quando há cadastro do par.
  svc.requestCode.mockImplementation(async (input) => {
    if (fake.profile && fake.profile.cpf === input.cpf && fake.profile.email === input.email) {
      fake.code = "482913";
      fake.codeUsed = false;
    }
    return { ok: true as const };
  });
  svc.verifyCode.mockImplementation(async (input) => {
    const p = fake.profile;
    if (!p || p.cpf !== input.cpf || p.email !== input.email || fake.code !== input.code || fake.codeUsed) {
      throw new ApiError("x", 400, "INVALID_CODE");
    }
    fake.codeUsed = true;
    return { name: p.name, phone: p.phone, birthDate: p.birthDate };
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("fluxo completo: agendar com saveProfile -> confirmar -> código -> verificar", () => {
  it("o POST leva saveProfile:true; nada é guardado antes da confirmação; depois dela o cadastro preenche o formulário", async () => {
    await bookIt(true);
    expect(fake.booked?.saveProfile).toBe(true);
    expect(fake.profile).toBeNull(); // criado só na confirmação

    await confirmIt();
    expect(fake.profile).toMatchObject({ cpf: CPF, email: EMAIL, name: "Joana Souza" });

    await askCode();
    expect(svc.requestCode).toHaveBeenCalledWith({ cpf: CPF, email: EMAIL, purpose: "PREFILL", captchaToken: "tok-1" });
    submitCode("482913");
    await screen.findByText(/Preenchemos o formulário/);
    expect(document.getElementById("donor-name")).toHaveValue("Joana Souza");
    expect(document.getElementById("donor-cpf")).toHaveValue("529.982.247-25");
    expect(document.getElementById("donor-email")).toHaveValue(EMAIL);
    expect(document.getElementById("donor-phone")).toHaveValue("(11) 91234-5678");
    expect(document.getElementById("donor-birth")).toHaveValue("1990-05-20");
    // Recuperar não marca a caixa de guardar: continua um ato explícito a cada agendamento.
    expect(screen.getByRole("checkbox", { name: /Guardar meus dados/ })).not.toBeChecked();
  });

  it("sem marcar a caixa: nada é guardado e a recuperação devolve o erro uniforme, sem preencher nada", async () => {
    await bookIt(false);
    expect("saveProfile" in (fake.booked as object)).toBe(false);
    await confirmIt();
    expect(fake.profile).toBeNull();

    await askCode();
    submitCode("482913");
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
    expect(document.getElementById("donor-name")).toHaveValue("");
    expect(document.getElementById("donor-cpf")).toHaveValue("");
  });

  it("marcou a caixa mas NUNCA confirmou o e-mail: nada de cadastro (anti-envenenamento)", async () => {
    await bookIt(true);
    expect(fake.profile).toBeNull();
    await askCode();
    submitCode("482913");
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
  });

  it("código errado não derruba a sessão: erro genérico, campo limpo e o código certo ainda funciona; reuso falha", async () => {
    await bookIt(true);
    await confirmIt();
    await askCode();
    submitCode("111111");
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
    expect(document.getElementById("recover-code")).toHaveValue("");
    submitCode("482913");
    await screen.findByText(/Preenchemos o formulário/);
    expect(svc.verifyCode).toHaveBeenCalledTimes(2);

    // Uso único: pedir de novo o mesmo código já consumido não preenche de novo.
    fake.code = "482913";
    fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
    set("recover-cpf", CPF);
    set("recover-email", EMAIL);
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    await screen.findByText(UNIFORM_SENT_MESSAGE);
    fake.codeUsed = true;
    submitCode("482913");
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
  });

  it("par que nunca se cadastrou vê a MESMA tela de 'código enviado' que quem tem cadastro (anti-enumeração)", async () => {
    await bookIt(true);
    await confirmIt();
    // Par com cadastro
    await askCode();
    const withProfile = screen.getByRole("status", { name: "" }).textContent;
    cleanup();
    // Par sem cadastro
    renderFlow();
    await pickSlot();
    fireEvent.click(screen.getByRole("button", { name: /Recuperar meus dados/ }));
    set("recover-cpf", "11144477735");
    set("recover-email", "ninguem@exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    await screen.findByText(UNIFORM_SENT_MESSAGE);
    expect(screen.getByText(UNIFORM_SENT_MESSAGE).textContent).toBe(withProfile);
  });
});
