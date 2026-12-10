import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import {
  buildUserUpdate, empresaErrorField, filterRoles, filterUsers, identidadeAccess, identidadeErrorMessage, identidadePaths, parseEmpresaParam,
  platformScopeLink, roleBlockReason, roleInUseMessage,
} from "./identidadeLogic";
import { redefinirSenhaSchema, roleFormSchema, usuarioCreateSchema, type Usuario } from "@/shared/identidade";
import { cnpjDigits, empresaCreateSchema } from "@/shared/plataforma";
import { maskCNPJ } from "@/lib/masks";

const user = (o: Partial<Usuario> = {}): Usuario => ({
  id: 1, empresaId: 1, nome: "Maria Souza", email: "maria@x.com", isActive: true, isEmpresaAdmin: false, isSuperAdmin: false,
  mustChangePassword: false, bloqueado: false, bloqueadoAte: null, ultimoLoginEm: null, roleIds: [], grants: [], denies: [], ...o,
});

describe("caminhos por escopo", () => {
  it("empresa usa /api/admin; plataforma usa /api/platform/empresas/:id", () => {
    expect(identidadePaths({ kind: "empresa" }).roles).toBe("/api/admin/roles");
    expect(identidadePaths({ kind: "plataforma", empresaId: 7 })).toEqual({ roles: "/api/platform/empresas/7/roles", usuarios: "/api/platform/empresas/7/usuarios", permissoes: "/api/platform/permissoes" });
    expect(platformScopeLink("/plataforma/usuarios", 7, { novo: "admin" })).toBe("/plataforma/usuarios?empresa=7&novo=admin");
    expect(parseEmpresaParam("12")).toBe(12);
    expect(parseEmpresaParam("0")).toBeNull();
    expect(parseEmpresaParam("1a")).toBeNull();
    expect(parseEmpresaParam(null)).toBeNull();
  });
});

describe("acesso do ator (guards da UI)", () => {
  it("gerir implica consultar; ler só consulta; super-admin gere tudo", () => {
    expect(identidadeAccess(["usuarios.gerir"], "usuarios")).toEqual({ canRead: true, canManage: true });
    expect(identidadeAccess(["usuarios.ler"], "usuarios")).toEqual({ canRead: true, canManage: false });
    expect(identidadeAccess(["papeis.gerir"], "usuarios")).toEqual({ canRead: false, canManage: false });
    expect(identidadeAccess(["plataforma.empresas.gerir"], "papeis")).toEqual({ canRead: true, canManage: true });
  });
});

describe("mensagens de erro", () => {
  const err = (status: number, code: string | undefined, msg = "x") => new ApiError(msg, status, code);
  it.each([
    [403, "PRIVILEGE_ESCALATION", /possui/], [409, "LAST_ADMIN", /ao menos um administrador/], [409, "SELF_MODIFICATION", /próprio acesso/],
    [409, "SELF_DEACTIVATION", /própria conta/], [409, "ROLE_IN_USE", /em uso/], [422, "UNKNOWN_PERMISSION", /catálogo/],
    [403, "OUTSIDE_CEILING", /teto/], [409, "EMAIL_IN_USE", /e-mail/],
  ])("%s %s tem texto amigável", (status, code, re) => {
    expect(identidadeErrorMessage(err(status, code))).toMatch(re);
  });
  it("sem código: usa 403/404 genéricos, a mensagem do 422 ou o padrão em 5xx", () => {
    expect(identidadeErrorMessage(err(403, undefined))).toMatch(/permissão/);
    expect(identidadeErrorMessage(err(404, undefined))).toMatch(/não foi encontrado/);
    expect(identidadeErrorMessage(err(422, "WEAK_PASSWORD", "Senha fraca"))).toBe("Senha fraca");
    expect(identidadeErrorMessage(err(500, undefined, "boom"), "Padrão")).toBe("Padrão");
  });
  it("papel em uso informa a quantidade", () => {
    expect(roleInUseMessage({ nome: "Recepção", usuarios: 2 })).toMatch(/2 usuários/);
    expect(roleInUseMessage({ nome: "Recepção", usuarios: 1 })).toMatch(/1 usuário\b/);
  });
  it("erros de empresa vão ao campo certo", () => {
    expect(empresaErrorField(err(409, "CNPJ_IN_USE"))?.field).toBe("cnpj");
    expect(empresaErrorField(err(409, "SLUG_IN_USE"))?.field).toBe("slug");
    expect(empresaErrorField(err(422, "VALIDATION", "CNPJ inválido: informe 14 dígitos"))?.field).toBe("cnpj");
    expect(empresaErrorField(err(500, undefined))).toBeNull();
  });
});

describe("filtros", () => {
  const list = [user({ id: 1 }), user({ id: 2, nome: "João", email: "joao@x.com", isActive: false }), user({ id: 3, nome: "Ana Álvares", email: "ana@x.com", bloqueado: true })];
  it("situação e busca sem acento", () => {
    expect(filterUsers(list, "", "ativos").map((u) => u.id)).toEqual([1, 3]);
    expect(filterUsers(list, "", "inativos").map((u) => u.id)).toEqual([2]);
    expect(filterUsers(list, "", "bloqueados").map((u) => u.id)).toEqual([3]);
    expect(filterUsers(list, "alvares", "todos").map((u) => u.id)).toEqual([3]);
    expect(filterUsers(list, "JOAO@", "todos").map((u) => u.id)).toEqual([2]);
  });
  it("papéis por nome/descrição", () => {
    const roles = [{ id: 1, nome: "Recepção", descricao: null, permissoes: [], usuarios: 0 }, { id: 2, nome: "Gestão", descricao: "relatórios", permissoes: [], usuarios: 0 }];
    expect(filterRoles(roles, "recepcao").map((r) => r.id)).toEqual([1]);
    expect(filterRoles(roles, "RELATORIOS").map((r) => r.id)).toEqual([2]);
  });
});

describe("edição só com o que mudou", () => {
  const base = user({ roleIds: [1, 2], grants: ["a.b"] });
  const same = { nome: base.nome, email: base.email, isEmpresaAdmin: false, roleIds: [2, 1], grants: ["a.b"], denies: [] };
  it("sem mudanças => corpo vazio (ordem dos papéis não conta)", () => {
    expect(buildUserUpdate(base, same)).toEqual({});
  });
  it("envia só os campos alterados", () => {
    expect(buildUserUpdate(base, { ...same, nome: " Maria S. ", denies: ["c.d"] })).toEqual({ nome: "Maria S.", denies: ["c.d"] });
  });
  it("papel com permissão não concedível é bloqueado", () => {
    const role = { id: 1, nome: "X", descricao: null, permissoes: ["a", "b"], usuarios: 0 };
    expect(roleBlockReason(role, new Set(["b"]))).toMatch(/\(1\)/);
    expect(roleBlockReason(role, new Set())).toBeNull();
  });
});

describe("schemas", () => {
  it("papel: nome obrigatório e limites", () => {
    expect(roleFormSchema.safeParse({ nome: "a", permissoes: [] }).success).toBe(false);
    expect(roleFormSchema.safeParse({ nome: "x".repeat(61), permissoes: [] }).success).toBe(false);
    expect(roleFormSchema.safeParse({ nome: "Recepção", descricao: "", permissoes: ["a.b"] }).success).toBe(true);
  });
  it("usuário: e-mail, senha mínima de 10", () => {
    const ok = { nome: "Maria", email: "m@x.com", senhaInicial: "1234567890", isEmpresaAdmin: false, roleIds: [], grants: [], denies: [] };
    expect(usuarioCreateSchema.safeParse(ok).success).toBe(true);
    expect(usuarioCreateSchema.safeParse({ ...ok, email: "x" }).success).toBe(false);
    expect(usuarioCreateSchema.safeParse({ ...ok, senhaInicial: "curta" }).success).toBe(false);
  });
  it("redefinir senha exige confirmação igual", () => {
    expect(redefinirSenhaSchema.safeParse({ novaSenha: "1234567890", confirmar: "1234567891" }).success).toBe(false);
    expect(redefinirSenhaSchema.safeParse({ novaSenha: "1234567890", confirmar: "1234567890" }).success).toBe(true);
  });
});

describe("CNPJ da empresa", () => {
  const empresa = { nome: "Hemose", slug: "hemose", permissoesTeto: ["a.b"], admin: { nome: "Admin", email: "a@x.com", senhaInicial: "1234567890" } };
  it("máscara e normalização para 14 dígitos", () => {
    expect(maskCNPJ("94005318000109")).toBe("94.005.318/0001-09");
    expect(maskCNPJ("94.005")).toBe("94.005");
    expect(cnpjDigits("94.005.318/0001-09")).toBe("94005318000109");
    expect(cnpjDigits(null)).toBe("");
  });
  it("formatado é enviado só com dígitos; vazio é omitido; menos de 14 é recusado", () => {
    const ok = empresaCreateSchema.safeParse({ ...empresa, cnpj: "94.005.318/0001-09" });
    expect(ok.success && ok.data.cnpj).toBe("94005318000109");
    const vazio = empresaCreateSchema.safeParse({ ...empresa, cnpj: "" });
    expect(vazio.success && vazio.data.cnpj).toBeUndefined();
    const semCampo = empresaCreateSchema.safeParse(empresa);
    expect(semCampo.success && semCampo.data.cnpj).toBeUndefined();
    const curto = empresaCreateSchema.safeParse({ ...empresa, cnpj: "123" });
    expect(!curto.success && curto.error.issues[0].message).toBe("CNPJ inválido: informe 14 dígitos");
  });
});
