import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft, ChevronRight, Copy, Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { formatDateISO } from "@/lib/format";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import {
  CAMPAIGN_ACTION_TYPES, CAMPAIGN_ACTION_TYPE_LABEL, CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABEL,
  type CampaignActionType, type CampaignListResponse, type CampaignStatus,
} from "@/shared/captacaoCampanha";
import { errorMessage } from "../captacaoLogic";
import { CampanhaExportButton } from "./CampanhaExportButton";
import { CampanhaStatusBadge, GoalProgress } from "./CampanhaBits";
import { campanhaAlerts } from "./campanhaAlerts";
import { aggregateIndicators, campanhaCloneHref, campanhaPath } from "./campanhaLogic";

interface CampanhaListProps {
  units: Unit[];
  services: Service[];
}

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 300;
const tile = "flex flex-col gap-2 rounded-[14px] border border-border bg-card p-4";
const pillCls = "h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold";

/** "Campanhas": lista paginada com filtros, indicadores agregados e progresso da meta; criar e abrir a gestão. */
export const CampanhaList: React.FC<CampanhaListProps> = ({ units, services }) => {
  const [data, setData] = useState<CampaignListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | "">("");
  const [typeFilter, setTypeFilter] = useState<CampaignActionType | "">("");
  const [unitFilter, setUnitFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const navigate = useNavigate();

  // Busca só vai ao servidor com 2+ caracteres (o back recusa menos que isso) e depois de uma pausa na digitação.
  useEffect(() => {
    const t = setTimeout(() => {
      const q = search.trim();
      setDebouncedSearch(q.length >= 2 ? q : "");
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await captacaoService.listCampanhas({
        status: statusFilter || undefined, actionType: typeFilter || undefined,
        unitId: unitFilter ? Number(unitFilter) : undefined, serviceId: serviceFilter ? Number(serviceFilter) : undefined,
        q: debouncedSearch || undefined, page, limit: PAGE_SIZE,
      }));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar as campanhas."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, unitFilter, serviceFilter, debouncedSearch, page]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? `Unidade #${id}`;
  const serviceName = (id: number) => services.find((s) => s.id === id)?.name ?? `Serviço #${id}`;
  const filterServices = useMemo(() => services.filter((s) => !unitFilter || s.unit_id === Number(unitFilter)), [services, unitFilter]);
  const items = useMemo(() => data?.items ?? [], [data]);
  const totals = useMemo(() => aggregateIndicators(items), [items]);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const hasFilters = !!(statusFilter || typeFilter || unitFilter || serviceFilter || debouncedSearch);
  const openCreate = () => navigate("/captacao/campanhas/nova");
  const withPageReset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const clearFilters = () => { setStatusFilter(""); setTypeFilter(""); setUnitFilter(""); setServiceFilter(""); setSearch(""); setDebouncedSearch(""); setPage(1); };

  const GRID = "lg:grid lg:grid-cols-[2fr_1.2fr_0.9fr_0.8fr_0.8fr_1.6fr_0.8fr] lg:gap-2.5";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <CampanhaExportButton items={items} label="Exportar CSV das campanhas desta página" />
        <Button type="button" onClick={openCreate} className="h-[42px] rounded-full px-5 text-sm font-bold">
          <Plus aria-hidden="true" /> Nova campanha
        </Button>
      </div>

      {data && items.length > 0 && (
        <dl aria-label="Indicadores desta página" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={tile}><dt className="text-[13px] font-bold text-muted-foreground">Campanhas ativas</dt>
            <dd className="text-[26px] font-extrabold leading-none tabular-nums">{totals.active}<span className="text-sm font-bold text-muted-foreground"> de {totals.campaigns}</span></dd></div>
          <div className={tile}><dt className="text-[13px] font-bold text-muted-foreground">Agendas vinculadas</dt>
            <dd className="text-[26px] font-extrabold leading-none tabular-nums">{totals.agendas}</dd></div>
          <div className={tile}><dt className="text-[13px] font-bold text-muted-foreground">Agendados</dt>
            <dd className="text-[26px] font-extrabold leading-none tabular-nums">{totals.scheduled}</dd></div>
          <div className={tile}><dt className="text-[13px] font-bold text-muted-foreground">Participantes x meta</dt>
            <dd className="text-[26px] font-extrabold leading-none tabular-nums">{totals.attended}<span className="text-sm font-bold text-muted-foreground"> / {totals.goalDonors}{totals.donorsPct != null ? ` (${totals.donorsPct}%)` : ""}</span></dd></div>
        </dl>
      )}

      <div role="search" aria-label="Filtrar campanhas" className="flex flex-wrap items-center gap-2.5">
        <label htmlFor="camp-f-q" className="sr-only">Buscar por nome ou código</label>
        <input id="camp-f-q" type="search" className="h-10 min-w-[240px] flex-1 rounded-full border border-input bg-white px-4 text-[13px]" value={search} placeholder="Buscar por nome ou código" onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <label htmlFor="camp-f-status" className="sr-only">Situação</label>
        <select id="camp-f-status" className={pillCls} value={statusFilter} onChange={(e) => withPageReset(setStatusFilter)(e.target.value as CampaignStatus | "")}>
          <option value="">Todas as situações</option>
          {CAMPAIGN_STATUSES.map((s) => <option key={s} value={s}>{CAMPAIGN_STATUS_LABEL[s]}</option>)}
        </select>
        <label htmlFor="camp-f-type" className="sr-only">Tipo de ação</label>
        <select id="camp-f-type" className={pillCls} value={typeFilter} onChange={(e) => withPageReset(setTypeFilter)(e.target.value as CampaignActionType | "")}>
          <option value="">Todos os tipos de ação</option>
          {CAMPAIGN_ACTION_TYPES.map((t) => <option key={t} value={t}>{CAMPAIGN_ACTION_TYPE_LABEL[t]}</option>)}
        </select>
        <label htmlFor="camp-f-unit" className="sr-only">Unidade</label>
        <select id="camp-f-unit" className={pillCls} value={unitFilter} onChange={(e) => { setUnitFilter(e.target.value); setServiceFilter(""); setPage(1); }}>
          <option value="">Todas as unidades</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <label htmlFor="camp-f-service" className="sr-only">Serviço</label>
        <select id="camp-f-service" className={pillCls} value={serviceFilter} onChange={(e) => withPageReset(setServiceFilter)(e.target.value)}>
          <option value="">Todos os serviços</option>
          {filterServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {hasFilters && (
          <Button type="button" variant="ghost" className="h-10 rounded-full font-bold text-secondary-foreground" onClick={clearFilters}>Limpar filtros</Button>
        )}
      </div>

      <AsyncBlock loading={loading && !data} error={error} onRetry={() => void load()} skeletonClassName="h-40">
        {data && items.length === 0 ? (
          hasFilters ? (
            <div className="rounded-[14px] border border-dashed border-border bg-card p-8 text-center text-sm text-slate-600">
              Nenhuma campanha para os filtros selecionados.
            </div>
          ) : (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent">
                <Megaphone className="size-8 text-primary" aria-hidden="true" />
              </div>
              <h4 className="mb-2 text-xl font-extrabold">Nenhuma campanha ainda</h4>
              <p className="mb-6 text-sm text-slate-600">Crie uma campanha para organizar um mutirão ou coleta com período, metas e agendas próprias.</p>
              <Button type="button" onClick={openCreate} className="h-11 rounded-full px-5 font-bold">
                <Plus aria-hidden="true" /> Criar primeira campanha
              </Button>
            </div>
          )
        ) : data ? (
          <section aria-label="Tabela de campanhas" className={`rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5 ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined}>
            <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${GRID}`}>
              <span>Campanha</span><span>Tipo de ação</span><span>Situação</span><span>Agendas</span><span>Agendados</span><span>Participantes (compareceram)</span><span className="text-center">Ações</span>
            </div>
            <ul aria-label="Campanhas" className="flex flex-col">
              {items.map((c) => {
                const alertCount = campanhaAlerts(c, new Date()).length;
                const donors = c.indicators.progress.donors;
                return (
                <li key={c.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 py-3 text-[13.5px] first:border-t-0 ${GRID}`}>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <strong className="break-words">{c.name}</strong>
                    <span className="text-xs text-slate-600">{c.campaignCode} · {formatDateISO(c.startsOn)} a {formatDateISO(c.endsOn)} · {unitName(c.unitId)} · {serviceName(c.serviceId)}</span>
                    {alertCount > 0 && <span className="self-start rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">{alertCount} alerta{alertCount > 1 ? "s" : ""}</span>}
                  </span>
                  <span className="text-slate-700">{CAMPAIGN_ACTION_TYPE_LABEL[c.actionType]}</span>
                  <span><CampanhaStatusBadge status={c.effectiveStatus} /></span>
                  <span>{c.indicators.totalAgendas}</span>
                  <span>{c.indicators.scheduled}</span>
                  <span className="min-w-0"><GoalProgress label="Doadores (compareceram)" value={donors.value} goal={donors.goal} pct={donors.pct} compact /></span>
                  <span className="flex items-center justify-center gap-1.5">
                    <Button type="button" variant="outline" className="h-[30px] rounded-full px-3 text-xs font-bold" onClick={() => navigate(campanhaCloneHref(c.id))} aria-label={`Duplicar campanha ${c.name}`}>
                      <Copy aria-hidden="true" /> Duplicar
                    </Button>
                    <Button type="button" variant="outline" className="h-[30px] rounded-full border-primary bg-accent px-3 text-xs font-bold text-secondary-foreground hover:bg-accent/70" onClick={() => navigate(campanhaPath(c.id))} aria-label={`Gerenciar campanha ${c.name}`}>
                      Abrir
                    </Button>
                  </span>
                </li>
                );
              })}
            </ul>

            {totalPages > 1 && (
              <nav aria-label="Paginação das campanhas" className="flex items-center justify-end gap-2 pb-0.5 pt-3">
                <span className="mr-auto text-xs font-bold text-slate-700" aria-live="polite">Página {data.page} de {totalPages}</span>
                <Button type="button" variant="outline" className="h-8 rounded-full px-3 text-[12.5px] font-bold" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft aria-hidden="true" /> Anterior
                </Button>
                <Button type="button" variant="outline" className="h-8 rounded-full px-3 text-[12.5px] font-bold" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
                  Próxima <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </section>
        ) : null}
      </AsyncBlock>
    </div>
  );
};
