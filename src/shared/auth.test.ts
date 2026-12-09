import { describe, it, expect } from "vitest";
import { loginErrorMessage, loginSchema, meSchema, trocarSenhaSchema } from "./auth";

describe("loginSchema", () => {
  it("aceita slug vazio/ausente e exige e-mail válido e senha", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", senha: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ slug: "  ", email: " a@b.co ", senha: "x" })).toMatchObject({ success: true, data: { slug: "", email: "a@b.co" } });
    expect(loginSchema.safeParse({ email: "", senha: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "sem-arroba", senha: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", senha: "" }).success).toBe(false);
  });
});

describe("trocarSenhaSchema", () => {
  const base = { senhaAtual: "provisoria-1", novaSenha: "nova-senha-123", confirmar: "nova-senha-123" };
  it("aceita senha com 10+ caracteres confirmada e diferente da atual", () => {
    expect(trocarSenhaSchema.safeParse(base).success).toBe(true);
  });
  it("recusa curta, sem confirmação e igual à atual", () => {
    expect(trocarSenhaSchema.safeParse({ ...base, novaSenha: "curta", confirmar: "curta" }).success).toBe(false);
    expect(trocarSenhaSchema.safeParse({ ...base, confirmar: "outra-coisa-1" }).success).toBe(false);
    expect(trocarSenhaSchema.safeParse({ ...base, novaSenha: "provisoria-1", confirmar: "provisoria-1" }).success).toBe(false);
    expect(trocarSenhaSchema.safeParse({ ...base, novaSenha: "          ", confirmar: "          " }).success).toBe(false);
  });
});

describe("meSchema", () => {
  it("valida o MeDto do back (empresa nula para o super-admin)", () => {
    const me = { usuario: { id: 1, nome: "Root", email: "r@x.co", isEmpresaAdmin: false, isSuperAdmin: true, mustChangePassword: false }, empresa: null, permissoes: ["plataforma.empresas.gerir"] };
    expect(meSchema.safeParse(me).success).toBe(true);
    expect(meSchema.safeParse({ ...me, permissoes: "x" }).success).toBe(false);
  });
});

describe("loginErrorMessage", () => {
  it("401 é genérico; 429 informa a espera; sem status = rede", () => {
    expect(loginErrorMessage({ status: 401 })).toMatch(/Credenciais inválidas/);
    expect(loginErrorMessage({ status: 429, retryAfterSeconds: 600 })).toMatch(/10 minutos/);
    expect(loginErrorMessage({ status: 429, retryAfterSeconds: 30 })).toMatch(/30 segundos/);
    expect(loginErrorMessage({ status: 404 })).toMatch(/não está habilitado/);
    expect(loginErrorMessage(new Error("Failed to fetch"))).toMatch(/conectar/);
  });
});
