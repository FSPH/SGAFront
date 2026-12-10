import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { Me } from "@/shared/auth";

const loginLocal = vi.hoisted(() => vi.fn());
vi.mock("@/utils/localSession", async () => {
  const actual = await vi.importActual<typeof import("@/utils/localSession")>("@/utils/localSession");
  return { ...actual, loginLocal };
});

import LoginPage from "./Login";

const me = (usuario: Partial<Me["usuario"]> = {}, permissoes = ["app.acessar", "chamada.operar"]): Me => ({
  usuario: { id: 1, nome: "Ana", email: "a@b.co", isEmpresaAdmin: false, isSuperAdmin: false, mustChangePassword: false, ...usuario },
  empresa: { id: 1, nome: "Emp", slug: "emp" },
  permissoes,
});

const renderPage = (entry = "/login") => render(
  <MemoryRouter initialEntries={[entry]}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/quick-access" element={<p>home</p>} />
      <Route path="/plataforma" element={<p>plataforma</p>} />
      <Route path="/trocar-senha" element={<p>trocar</p>} />
    </Routes>
  </MemoryRouter>,
);

const fill = (email: string, senha: string) => {
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: senha } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

beforeEach(() => { vi.stubEnv("VITE_AUTH_MODE", "local"); loginLocal.mockReset(); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe("LoginPage", () => {
  it("só tem e-mail e senha (sem empresa, sem modo plataforma)", () => {
    renderPage("/login?plataforma=1");
    expect(screen.getByLabelText("E-mail")).toBeTruthy();
    expect(screen.getByLabelText("Senha")).toBeTruthy();
    expect(screen.queryByLabelText(/empresa/i)).toBeNull();
    expect(screen.queryByText(/acesso da plataforma/i)).toBeNull();
    expect(screen.getByText(/Peça ao administrador da sua empresa/)).toBeTruthy();
  });

  it("valida campos e foca o primeiro com erro", () => {
    renderPage();
    submit();
    expect(screen.getByText("Informe o e-mail")).toBeTruthy();
    expect(screen.getByText("Informe a senha")).toBeTruthy();
    expect(document.activeElement?.id).toBe("login-email");
    expect(loginLocal).not.toHaveBeenCalled();
  });

  it("mostra/oculta a senha", () => {
    renderPage();
    const input = screen.getByLabelText("Senha") as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(input.type).toBe("text");
  });

  it("redireciona: super-admin, troca obrigatória e demais", async () => {
    loginLocal.mockResolvedValueOnce(me({ isSuperAdmin: true }, ["plataforma.empresas.gerir"]));
    renderPage();
    fill("root@x.co", "senha");
    submit();
    expect(await screen.findByText("plataforma")).toBeTruthy();
    expect(loginLocal).toHaveBeenCalledWith({ email: "root@x.co", senha: "senha" });
    cleanup();

    loginLocal.mockResolvedValueOnce(me({ mustChangePassword: true }));
    renderPage();
    fill("a@b.co", "senha");
    submit();
    expect(await screen.findByText("trocar")).toBeTruthy();
    cleanup();

    loginLocal.mockResolvedValueOnce(me());
    renderPage();
    fill("a@b.co", "senha");
    submit();
    expect(await screen.findByText("home")).toBeTruthy();
  });

  it("401 genérico, limpa a senha e foca nela; 429 informa o tempo; rede", async () => {
    loginLocal.mockRejectedValueOnce({ status: 401 });
    renderPage();
    fill("a@b.co", "errada");
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe("E-mail ou senha inválidos.");
    await waitFor(() => expect(document.activeElement?.id).toBe("login-senha"));
    expect((screen.getByLabelText("Senha") as HTMLInputElement).value).toBe("");

    loginLocal.mockRejectedValueOnce({ status: 429, retryAfterSeconds: 120 });
    fill("a@b.co", "x");
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/2 minutos/);

    loginLocal.mockRejectedValueOnce(new Error("Failed to fetch"));
    fill("a@b.co", "x");
    submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/conectar ao servidor/));
  });

  it("impede envio duplicado durante o carregamento", async () => {
    let resolve!: (m: Me) => void;
    loginLocal.mockReturnValueOnce(new Promise<Me>((r) => { resolve = r; }));
    renderPage();
    fill("a@b.co", "x");
    submit();
    const btn = await screen.findByRole("button", { name: /Entrando/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Entrar" }));
    expect(loginLocal).toHaveBeenCalledTimes(1);
    resolve(me());
    expect(await screen.findByText("home")).toBeTruthy();
  });
});
