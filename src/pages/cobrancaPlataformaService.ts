/**
 * Serviço do painel de cobrança de plataforma.
 * Todos os fetches para /api/platform/billing/*.
 * Mapeia os campos do backend (camelCase backend) para o shape esperado pelo front.
 */
import { apiClient } from "@/lib/apiClient";

// ── Tipos front ───────────────────────────────────────────────────────────────

export type EstadoAcesso =
  | "ISENTA" | "TRIAL" | "ATIVA" | "AVISO" | "RESTRITA" | "SUSPENSA" | "CORTADA";

export interface EmpresaCobranca {
  id: number;
  nome: string;
  estado: EstadoAcesso;
  diasAtraso?: number;
  proximoPagamento?: string;
  precoVigenteCentavos?: number;
  trialFim?: string;
  isenta: boolean;
  motivoIsencao?: string;
}

export interface ListaEmpresasCobrancaResult { items: EmpresaCobranca[]; }

export interface Modulo {
  id: number;
  nome: string;
  code: string;
  is_active: boolean;
  descricao?: string;
  permission_modules?: string;
  precoVigenteCentavos?: number;
  stripeSincronizado?: boolean;
  stripeSyncError?: string | null;
}

export interface ListaModulosResult { items: Modulo[]; }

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
  is_active?: boolean;
}

export interface PrecoCreateInput {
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

export interface ReguaUpdateInput extends ReguaConfig { motivo: string; }
export interface ReguaOverrideUpdateInput extends ReguaOverride { motivo: string; }

// ── Tipos backend ─────────────────────────────────────────────────────────────

interface BackendConta {
  empresaId: number;
  empresaNome: string;
  empresaSlug: string;
  empresaAtiva: boolean;
  exempt: boolean;
  exemptReason: string | null;
  trialEndsAt: string | null;
  accessState: string;
  accessStateSince: string;
  nextReviewAt: string | null;
  factsVerifiedAt: string | null;
  entitlementsVersion: number;
}

interface BackendModulo {
  id: number;
  code: string;
  nome: string;
  descricao: string | null;
  permissionModules: string[];
  ativo: boolean;
  ordem: number;
  stripeSincronizado: boolean;
  stripeSyncError: string | null;
  precoAtual: { amountCents: number; } | null;
}

interface BackendRegua {
  trialDays?: number;
  diasAviso?: number;
  diasRestrita?: number;
  diasSuspensa?: number;
  diasCortada?: number;
  staleHours?: number;
  trial_days?: number;
  dias_aviso?: number;
  dias_restrita?: number;
  dias_suspensa?: number;
  dias_cortada?: number;
  stale_hours?: number;
}

// ── Mapeamento ────────────────────────────────────────────────────────────────

function mapConta(b: BackendConta): EmpresaCobranca {
  return {
    id: b.empresaId,
    nome: b.empresaNome,
    estado: b.accessState as EstadoAcesso,
    isenta: b.exempt,
    motivoIsencao: b.exemptReason ?? undefined,
    trialFim: b.trialEndsAt ?? undefined,
    proximoPagamento: b.nextReviewAt ?? undefined,
  };
}

function mapModulo(b: BackendModulo): Modulo {
  return {
    id: b.id,
    code: b.code,
    nome: b.nome,
    is_active: b.ativo,
    descricao: b.descricao ?? undefined,
    permission_modules: b.permissionModules?.join(", ") ?? "",
    precoVigenteCentavos: b.precoAtual?.amountCents,
    stripeSincronizado: b.stripeSincronizado,
    stripeSyncError: b.stripeSyncError,
  };
}

function mapRegua(b: BackendRegua): ReguaConfig {
  return {
    trial_days: b.trial_days ?? b.trialDays ?? 14,
    dias_aviso: b.dias_aviso ?? b.diasAviso ?? 0,
    dias_restrita: b.dias_restrita ?? b.diasRestrita ?? 10,
    dias_suspensa: b.dias_suspensa ?? b.diasSuspensa ?? 30,
    dias_cortada: b.dias_cortada ?? b.diasCortada ?? 60,
    stale_hours: b.stale_hours ?? b.staleHours ?? 48,
  };
}

/** Override de régua por empresa: só mapeia os campos presentes (sem defaults). */
function mapReguaOverride(b: BackendRegua): ReguaOverride {
  const r: ReguaOverride = {};
  const td = b.trial_days ?? b.trialDays; if (td != null) r.trial_days = td;
  const av = b.dias_aviso ?? b.diasAviso; if (av != null) r.dias_aviso = av;
  const re = b.dias_restrita ?? b.diasRestrita; if (re != null) r.dias_restrita = re;
  const su = b.dias_suspensa ?? b.diasSuspensa; if (su != null) r.dias_suspensa = su;
  const co = b.dias_cortada ?? b.diasCortada; if (co != null) r.dias_cortada = co;
  const sh = b.stale_hours ?? b.staleHours; if (sh != null) r.stale_hours = sh;
  return r;
}

// ── Empresas ──────────────────────────────────────────────────────────────────

async function listEmpresas(params?: { estado?: string; busca?: string }): Promise<EmpresaCobranca[]> {
  const qs = new URLSearchParams();
  if (params?.estado) qs.set("estado", params.estado);
  if (params?.busca) qs.set("busca", params.busca);
  const q = qs.toString();
  const res = await apiClient<{ items: BackendConta[] }>(`/api/platform/billing/empresas${q ? "?" + q : ""}`);
  return (res.items ?? []).map(mapConta);
}

async function reavaliarEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/reavaliar`, { method: "POST" });
}

async function reconciliarEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/reconciliar`, { method: "POST" });
}

async function estenderTrial(id: number, trialFim: string): Promise<EmpresaCobranca> {
  const b = await apiClient<BackendConta>(`/api/platform/billing/empresas/${id}/trial`, {
    method: "PUT",
    body: JSON.stringify({ trialEndsAt: trialFim, motivo: "Extensão de trial" }),
  });
  return mapConta(b);
}

async function setIsencao(id: number, isenta: boolean, motivo?: string): Promise<EmpresaCobranca> {
  const b = await apiClient<BackendConta>(`/api/platform/billing/empresas/${id}/isencao`, {
    method: "PUT",
    body: JSON.stringify({ exempt: isenta, motivo: motivo ?? null }),
  });
  return mapConta(b);
}

// ── Régua por empresa ──────────────────────────────────────────────────────────

async function getReguaEmpresa(id: number): Promise<ReguaOverride> {
  const b = await apiClient<BackendRegua>(`/api/platform/billing/empresas/${id}/regua`);
  return mapReguaOverride(b);
}

async function setReguaEmpresa(id: number, data: ReguaOverrideUpdateInput): Promise<ReguaOverride> {
  const b = await apiClient<BackendRegua>(`/api/platform/billing/empresas/${id}/regua`, {
    method: "PUT",
    body: JSON.stringify({
      trialDays: data.trial_days ?? null,
      diasAviso: data.dias_aviso ?? null,
      diasRestrita: data.dias_restrita ?? null,
      diasSuspensa: data.dias_suspensa ?? null,
      diasCortada: data.dias_cortada ?? null,
      staleHours: data.stale_hours ?? null,
      motivo: data.motivo,
    }),
  });
  return mapRegua(b);
}

async function deleteReguaEmpresa(id: number): Promise<void> {
  await apiClient<unknown>(`/api/platform/billing/empresas/${id}/regua`, { method: "DELETE" });
}

// ── Módulos ───────────────────────────────────────────────────────────────────

async function listModulos(): Promise<Modulo[]> {
  const res = await apiClient<{ items: BackendModulo[] }>("/api/platform/billing/modulos");
  return (res.items ?? []).map(mapModulo);
}

async function createModulo(data: ModuloCreateInput): Promise<Modulo> {
  const b = await apiClient<BackendModulo>("/api/platform/billing/modulos", {
    method: "POST",
    body: JSON.stringify({
      nome: data.nome,
      code: data.code,
      descricao: data.descricao,
      permissionModules: data.permission_modules?.split(",").map(s => s.trim()).filter(Boolean) ?? [],
    }),
  });
  return mapModulo(b);
}

async function updateModulo(id: number, data: ModuloUpdateInput): Promise<Modulo> {
  const b = await apiClient<BackendModulo>(`/api/platform/billing/modulos/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      nome: data.nome,
      descricao: data.descricao,
      ativo: data.is_active,
      permissionModules: data.permission_modules?.split(",").map(s => s.trim()).filter(Boolean),
    }),
  });
  return mapModulo(b);
}

async function toggleModulo(id: number, is_active: boolean): Promise<Modulo> {
  return updateModulo(id, { is_active });
}

async function addPreco(id: number, data: PrecoCreateInput): Promise<Modulo> {
  const b = await apiClient<BackendModulo>(`/api/platform/billing/modulos/${id}/precos`, {
    method: "POST",
    body: JSON.stringify({ amountCents: data.valorCentavos, motivo: data.motivo }),
  });
  return mapModulo(b);
}

async function sincronizarModulo(id: number): Promise<Modulo> {
  const b = await apiClient<BackendModulo>(`/api/platform/billing/modulos/${id}/sincronizar`, { method: "POST" });
  return mapModulo(b);
}

// ── Régua global ──────────────────────────────────────────────────────────────

async function getRegua(): Promise<ReguaConfig> {
  const b = await apiClient<BackendRegua>("/api/platform/billing/regua");
  return mapRegua(b);
}

async function updateRegua(data: ReguaUpdateInput): Promise<ReguaConfig> {
  const b = await apiClient<BackendRegua>("/api/platform/billing/regua", {
    method: "PUT",
    body: JSON.stringify({
      trialDays: data.trial_days,
      diasAviso: data.dias_aviso,
      diasRestrita: data.dias_restrita,
      diasSuspensa: data.dias_suspensa,
      diasCortada: data.dias_cortada,
      staleHours: data.stale_hours,
      motivo: data.motivo,
    }),
  });
  return mapRegua(b);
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
