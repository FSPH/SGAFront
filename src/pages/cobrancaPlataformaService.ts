/**
 * Serviço do painel de cobrança de plataforma.
 * Todos os fetches para /api/platform/billing/*.
 */
import { apiClient } from "@/lib/apiClient";

// ── Tipos ──────────────────────────────────────────────────────────────────────

export type EstadoAcesso =
  | "ISENTA"
  | "TRIAL"
  | "ATIVA"
  | "AVISO"
  | "RESTRITA"
  | "SUSPENSA"
  | "CORTADA";

export interface EmpresaCobranca {
  id: number;
  nome: string;
  estado: EstadoAcesso;
  /** Dias em atraso (presente quando > 0). */
  diasAtraso?: number;
  /** Data ISO da próxima cobrança (ausente quando ISENTA/TRIAL). */
  proximoPagamento?: string;
  /** Valor da assinatura vigente em R$ (centavos). */
  precoVigenteCentavos?: number;
  /** Data de fim do trial (apenas estado TRIAL). */
  trialFim?: string;
  /** Empresa está isenta de cobrança. */
  isenta: boolean;
  /** Motivo da isenção (quando isenta=true). */
  motivoIsencao?: string;
}

export interface ListaEmpresasCobrancaResult {
  items: EmpresaCobranca[];
}

export interface Modulo {
  id: number;
  nome: string;
  code: string;
  is_active: boolean;
  descricao?: string;
  permission_modules?: string;
  /** Preço vigente em centavos. */
  precoVigenteCentavos?: number;
}

export interface ListaModulosResult {
  items: Modulo[];
}

export interface ModuloCreateInput {
  nome: string;
  code: string;
  descricao?: string;
  permission_modules?: string;
}

export interface ModuloUpdateInput {
  nome?: string;
  descricao?: string;
  permission_modules?: string;
}

export interface PrecoCreateInput {
  /** Valor em centavos. */
  valorCentavos: number;
  motivo: string;
}

export interface ReguaConfig {
  trial_days: number;
  dias_aviso: number;
  dias_restrita: number;
  dias_suspensa: number;
  dias_cortada: number;
  stale_hours: number;
}

export type ReguaOverride = Partial<ReguaConfig>;

export interface ReguaUpdateInput extends ReguaConfig {
  motivo: string;
}

export interface ReguaOverrideUpdateInput extends ReguaOverride {
  motivo: string;
}

// ── Empresas ──────────────────────────────────────────────────────────────────

async function listEmpresas(): Promise<EmpresaCobranca[]> {
  const res = await apiClient<ListaEmpresasCobrancaResult>("/api/platform/billing/empresas");
  return res.items;
}

async function reavaliarEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/reavaliar`, { method: "POST" });
}

async function reconciliarEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/reconciliar`, { method: "POST" });
}

async function estenderTrial(id: number, trialFim: string): Promise<EmpresaCobranca> {
  return apiClient<EmpresaCobranca>(`/api/platform/billing/empresas/${id}/trial`, {
    method: "PUT",
    body: JSON.stringify({ trialFim }),
  });
}

async function setIsencao(id: number, isenta: boolean, motivo?: string): Promise<EmpresaCobranca> {
  return apiClient<EmpresaCobranca>(`/api/platform/billing/empresas/${id}/isencao`, {
    method: "PUT",
    body: JSON.stringify({ isenta, motivo }),
  });
}

// ── Régua por empresa ──────────────────────────────────────────────────────────

async function getReguaEmpresa(id: number): Promise<ReguaOverride> {
  return apiClient<ReguaOverride>(`/api/platform/billing/empresas/${id}/regua`);
}

async function setReguaEmpresa(id: number, data: ReguaOverrideUpdateInput): Promise<ReguaOverride> {
  return apiClient<ReguaOverride>(`/api/platform/billing/empresas/${id}/regua`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

async function deleteReguaEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/regua`, { method: "DELETE" });
}

// ── Módulos ───────────────────────────────────────────────────────────────────

async function listModulos(): Promise<Modulo[]> {
  const res = await apiClient<ListaModulosResult>("/api/platform/billing/modulos");
  return res.items;
}

async function createModulo(data: ModuloCreateInput): Promise<Modulo> {
  return apiClient<Modulo>("/api/platform/billing/modulos", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

async function updateModulo(id: number, data: ModuloUpdateInput): Promise<Modulo> {
  return apiClient<Modulo>(`/api/platform/billing/modulos/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

async function toggleModulo(id: number, is_active: boolean): Promise<Modulo> {
  return apiClient<Modulo>(`/api/platform/billing/modulos/${id}`, {
    method: "PUT",
    body: JSON.stringify({ is_active }),
  });
}

async function addPreco(id: number, data: PrecoCreateInput): Promise<Modulo> {
  return apiClient<Modulo>(`/api/platform/billing/modulos/${id}/precos`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

async function sincronizarModulo(id: number): Promise<Modulo> {
  return apiClient<Modulo>(`/api/platform/billing/modulos/${id}/sincronizar`, { method: "POST" });
}

// ── Régua global ──────────────────────────────────────────────────────────────

async function getRegua(): Promise<ReguaConfig> {
  return apiClient<ReguaConfig>("/api/platform/billing/regua");
}

async function updateRegua(data: ReguaUpdateInput): Promise<ReguaConfig> {
  return apiClient<ReguaConfig>("/api/platform/billing/regua", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// ── Export ────────────────────────────────────────────────────────────────────

export const cobrancaPlataformaService = {
  listEmpresas,
  reavaliarEmpresa,
  reconciliarEmpresa,
  estenderTrial,
  setIsencao,
  getReguaEmpresa,
  setReguaEmpresa,
  deleteReguaEmpresa,
  listModulos,
  createModulo,
  updateModulo,
  toggleModulo,
  addPreco,
  sincronizarModulo,
  getRegua,
  updateRegua,
};
