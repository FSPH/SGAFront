import { apiClient } from "@/lib/apiClient";
import { identidadePaths, type IdentidadeScope } from "@/components/admin/identidadeLogic";
import {
  catalogoPermissoesSchema, roleListSchema, roleSchema, usuarioListSchema, usuarioSchema,
  type CatalogoPermissoes, type Role, type Usuario,
} from "@/shared/identidade";
import { empresaListSchema, empresaSchema, type Empresa } from "@/shared/plataforma";

const json = (body: unknown) => JSON.stringify(body);

/** Chamadas de papéis, usuários e empresas (modo local). O back valida e autoriza; aqui só montamos caminho e validamos a resposta. */
export const identidadeService = {
  async catalogo(scope: IdentidadeScope): Promise<CatalogoPermissoes> {
    return catalogoPermissoesSchema.parse(await apiClient<unknown>(identidadePaths(scope).permissoes));
  },

  async roles(scope: IdentidadeScope): Promise<Role[]> {
    return roleListSchema.parse(await apiClient<unknown>(identidadePaths(scope).roles)).items;
  },
  async createRole(scope: IdentidadeScope, body: { nome: string; descricao?: string | null; permissoes: string[] }): Promise<Role> {
    return roleSchema.parse(await apiClient<unknown>(identidadePaths(scope).roles, { method: "POST", body: json(body) }));
  },
  async updateRole(scope: IdentidadeScope, id: number, body: { nome?: string; descricao?: string | null; permissoes?: string[] }): Promise<Role> {
    return roleSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).roles}/${id}`, { method: "PUT", body: json(body) }));
  },
  async deleteRole(scope: IdentidadeScope, id: number): Promise<void> {
    await apiClient<unknown>(`${identidadePaths(scope).roles}/${id}`, { method: "DELETE" });
  },
  async cloneRole(scope: IdentidadeScope, id: number, nome?: string): Promise<Role> {
    return roleSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).roles}/${id}/clonar`, { method: "POST", body: json(nome ? { nome } : {}) }));
  },

  async usuarios(scope: IdentidadeScope, busca?: string): Promise<{ items: Usuario[]; total: number }> {
    const q = new URLSearchParams({ pageSize: "200" });
    if (busca?.trim()) q.set("busca", busca.trim());
    return usuarioListSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).usuarios}?${q.toString()}`));
  },
  async createUsuario(scope: IdentidadeScope, body: Record<string, unknown>): Promise<Usuario> {
    return usuarioSchema.parse(await apiClient<unknown>(identidadePaths(scope).usuarios, { method: "POST", body: json(body) }));
  },
  async updateUsuario(scope: IdentidadeScope, id: number, body: Record<string, unknown>): Promise<Usuario> {
    return usuarioSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).usuarios}/${id}`, { method: "PUT", body: json(body) }));
  },
  async usuarioAction(scope: IdentidadeScope, id: number, action: "ativar" | "desativar" | "desbloquear"): Promise<Usuario> {
    return usuarioSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).usuarios}/${id}/${action}`, { method: "POST" }));
  },
  async redefinirSenha(scope: IdentidadeScope, id: number, novaSenha: string): Promise<Usuario> {
    return usuarioSchema.parse(await apiClient<unknown>(`${identidadePaths(scope).usuarios}/${id}/redefinir-senha`, { method: "POST", body: json({ novaSenha }) }));
  },

  // Plataforma (super-admin)
  async empresas(): Promise<Empresa[]> {
    return empresaListSchema.parse(await apiClient<unknown>("/api/platform/empresas")).items;
  },
  async empresa(id: number): Promise<Empresa> {
    return empresaSchema.parse(await apiClient<unknown>(`/api/platform/empresas/${id}`));
  },
  async setEmpresaAtiva(id: number, isActive: boolean): Promise<Empresa> {
    return empresaSchema.parse(await apiClient<unknown>(`/api/platform/empresas/${id}`, { method: "PUT", body: json({ isActive }) }));
  },
  async setEmpresaTeto(id: number, permissoes: string[]): Promise<Empresa> {
    return empresaSchema.parse(await apiClient<unknown>(`/api/platform/empresas/${id}/teto`, { method: "PUT", body: json({ permissoes }) }));
  },
};
