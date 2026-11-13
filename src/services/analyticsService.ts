import { downloadBlob } from "@/lib/downloadFile";
import { apiClient, API_FALLBACK } from "@/lib/apiClient";
import {
  KpisResponseSchema, TimeseriesResponseSchema, DemandResponseSchema, SlaResponseSchema, AnalyticsTargetsSchema,
  SlaStepsResponseSchema, SlaOperatorsResponseSchema,
  type KpisResponse, type TimeseriesResponse, type DemandResponse, type SlaResponse, type AnalyticsTargets,
  type SlaStepsResponse, type SlaOperatorsResponse,
} from "@/shared/types";
import type { z } from "zod";

/** Trecho seguro para nome de arquivo (só [A-Za-z0-9_-], até 32 chars). */
const safeName = (v: string): string => String(v).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);

export interface AnalyticsFilterParams {
  from: string;
  to: string;
  unitId?: number;
  serviceId?: number;
  priority?: "all" | "priority" | "normal";
  status?: string[];
  hourFrom?: number;
  hourTo?: number;
  compare?: "none" | "previous";
}

export function buildAnalyticsQuery(f: AnalyticsFilterParams, extra: Record<string, string | number | undefined> = {}): string {
  const q = new URLSearchParams();
  q.set("from", f.from);
  q.set("to", f.to);
  if (f.unitId != null) q.set("unitId", String(f.unitId));
  if (f.serviceId != null) q.set("serviceId", String(f.serviceId));
  if (f.priority && f.priority !== "all") q.set("priority", f.priority);
  if (f.status && f.status.length > 0) q.set("status", f.status.join(","));
  if (f.hourFrom != null && f.hourTo != null) {
    q.set("hourFrom", String(f.hourFrom));
    q.set("hourTo", String(f.hourTo));
  }
  if (f.compare && f.compare !== "none") q.set("compare", f.compare);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) q.set(k, String(v));
  return q.toString();
}

/** Valida a resposta com zod; divergência de contrato vira erro explícito (não dado enganoso). */
async function get<S extends z.ZodTypeAny>(path: string, schema: S, signal?: AbortSignal): Promise<z.infer<S>> {
  const raw = await apiClient<unknown>(path, { signal });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    console.error("Resposta de analytics fora do contrato:", parsed.error.issues);
    throw new Error("A resposta do servidor não corresponde ao formato esperado.");
  }
  return parsed.data;
}

function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_BASE as string | undefined;
  if (window.location.protocol === "file:") return `${(base || API_FALLBACK).replace(/\/$/, "")}${path}`;
  return base ? `${base.replace(/\/$/, "")}${path}` : path;
}

export const analyticsService = {
  getKpis: (f: AnalyticsFilterParams, signal?: AbortSignal): Promise<KpisResponse> =>
    get(`/api/analytics/kpis?${buildAnalyticsQuery(f)}`, KpisResponseSchema, signal),
  getTimeseries: (f: AnalyticsFilterParams, granularity: "day" | "week" | "month", signal?: AbortSignal): Promise<TimeseriesResponse> =>
    get(`/api/analytics/timeseries?${buildAnalyticsQuery(f, { granularity })}`, TimeseriesResponseSchema, signal),
  getDemand: (f: AnalyticsFilterParams, metric: "issued" | "called" | "finished", signal?: AbortSignal): Promise<DemandResponse> =>
    get(`/api/analytics/demand?${buildAnalyticsQuery(f, { metric })}`, DemandResponseSchema, signal),
  getSla: (f: AnalyticsFilterParams, page: number, pageSize: number, signal?: AbortSignal): Promise<SlaResponse> =>
    get(`/api/analytics/sla?${buildAnalyticsQuery(f, { page, pageSize, sort: "delay_desc" })}`, SlaResponseSchema, signal),
  /** Espera por etapa do fluxo (só tickets com eventos). */
  getSlaSteps: (f: AnalyticsFilterParams, signal?: AbortSignal): Promise<SlaStepsResponse> =>
    get(`/api/analytics/sla/steps?${buildAnalyticsQuery(f)}`, SlaStepsResponseSchema, signal),
  /** Ranking de operadores (resposta e atendimento); admin-only. O filtro de operador não se aplica. */
  getSlaOperators: (f: AnalyticsFilterParams, signal?: AbortSignal): Promise<SlaOperatorsResponse> =>
    get(`/api/analytics/sla/operators?${buildAnalyticsQuery(f)}`, SlaOperatorsResponseSchema, signal),
  getTargets: (signal?: AbortSignal): Promise<AnalyticsTargets> => get("/api/analytics/targets", AnalyticsTargetsSchema, signal),
  updateTargets: (body: { defaultWaitMinutes?: number | null; overrides?: AnalyticsTargets["overrides"]; timezone?: string }) =>
    apiClient<unknown>("/api/analytics/targets", { method: "PUT", body: JSON.stringify(body) }),

  /** Baixa o CSV pelo backend (mesmos filtros da tela), com cookies de sessão. */
  async exportCsv(
    report: "performance" | "demand" | "sla",
    f: AnalyticsFilterParams,
    extra: { granularity?: "day" | "week" | "month"; metric?: "issued" | "called" | "finished" } = {},
  ): Promise<void> {
    const res = await fetch(apiUrl(`/api/analytics/export?${buildAnalyticsQuery(f, { report, format: "csv", ...extra })}`), {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = `Falha ao exportar (status ${res.status}).`;
      try {
        const j = await res.json();
        if (j?.error && typeof j.error === "string") msg = j.error;
      } catch {
        /* corpo não-JSON */
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    downloadBlob(blob, `analytics-${report}-${safeName(f.from)}_${safeName(f.to)}.csv`);
  },
};
