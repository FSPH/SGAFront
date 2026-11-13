import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft, ChevronRight, Copy, Megaphone, Plus, Search, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { formatDateISO } from "@/lib/format";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import {
  CAMPAIGN_ACTION_TYPES, CAMPAIGN_ACTION_TYPE_LABEL, CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABEL,
  type CampaignActionType, type CampaignListResponse, type CampaignStatus,
} from "@/shared/captacaoCampanha";
import { badge } from "../AgendaStatusBadge";
import { errorMessage } from "../captacaoLogic";
import { fieldCls, smallLabelCls } from "../fieldStyles";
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
const tile = "rounded-xl border border-slate-200 bg-white/70 backdrop-blur-md p-3";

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">Campanhas de Captação</h3>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Ações de captação com período, metas e agendas próprias. {data ? `${data.total} campanha${data.total !== 1 ? "s" : ""}.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CampanhaExportButton items={items} label="Exportar CSV das campanhas desta página" />
          <button type="button" onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <Plus className="w-4 h-4" aria-hidden="true" /> Nova campanha
        </button>
        </div>
      </div>

      <div role="search" aria-label="Filtrar campanhas" className="flex flex-wrap items-end gap-3 bg-white/70 backdrop-blur-md p-3 rounded-2xl border border-slate-200/50 shadow-sm">
        <div className="w-full sm:w-56">
          <label htmlFor="camp-f-q" className={smallLabelCls}>Buscar por nome ou código</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input id="camp-f-q" type="search" className={`${fieldCls} pl-8`} value={search} placeholder="Mín. 2 letras" onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        <div className="w-40">
          <label htmlFor="camp-f-status" className={smallLabelCls}>Situação</label>
          <select id="camp-f-status" className={fieldCls} value={statusFilter} onChange={(e) => withPageReset(setStatusFilter)(e.target.value as CampaignStatus | "")}>
            <option value="">Todas</option>
            {CAMPAIGN_STATUSES.map((s) => <option key={s} value={s}>{CAMPAIGN_STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div className="w-48">
          <label htmlFor="camp-f-type" className={smallLabelCls}>Tipo de ação</label>
          <select id="camp-f-type" className={fieldCls} value={typeFilter} onChange={(e) => withPageReset(setTypeFilter)(e.target.value as CampaignActionType | "")}>
            <option value="">Todos</option>
            {CAMPAIGN_ACTION_TYPES.map((t) => <option key={t} value={t}>{CAMPAIGN_ACTION_TYPE_LABEL[t]}</option>)}
          </select>
        </div>
        <div className="w-48">
          <label htmlFor="camp-f-unit" className={smallLabelCls}>Unidade</label>
          <select id="camp-f-unit" className={fieldCls} value={unitFilter} onChange={(e) => { setUnitFilter(e.target.value); setServiceFilter(""); setPage(1); }}>
            <option value="">Todas</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="w-48">
          <label htmlFor="camp-f-service" className={smallLabelCls}>Serviço</label>
          <select id="camp-f-service" className={fieldCls} value={serviceFilter} onChange={(e) => withPageReset(setServiceFilter)(e.target.value)}>
            <option value="">Todos</option>
            {filterServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        {hasFilters && (
          <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9" onClick={clearFilters}>Limpar filtros</Button>
        )}
      </div>

      <AsyncBlock loading={loading && !data} error={error} onRetry={() => void load()} skeletonClassName="h-40">
        {data && items.length === 0 ? (
          hasFilters ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-8 text-center text-sm text-slate-600">
              Nenhuma campanha para os filtros selecionados.
            </div>
          ) : (
            <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-emerald-200/60 p-12 text-center">
              <div className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-4">
                <Megaphone className="w-10 h-10 text-emerald-700" aria-hidden="true" />
              </div>
              <h4 className="text-xl font-black text-slate-800 mb-2">Nenhuma campanha ainda</h4>
              <p className="text-slate-600 text-sm font-medium mb-6">Crie uma campanha para organizar um mutirão ou coleta com período, metas e agendas próprias.</p>
              <button type="button" onClick={openCreate}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-sm font-black rounded-xl shadow-sm hover:-translate-y-0.5 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                <Plus className="w-4 h-4" aria-hidden="true" /> Criar primeira campanha
              </button>
            </div>
          )
        ) : data ? (
          <div className={`space-y-4 ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined}>
            <dl aria-label="Indicadores desta página" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={tile}><dt className="text-[11px] font-black uppercase tracking-wider text-slate-600">Campanhas ativas</dt>
                <dd className="text-2xl font-black tabular-nums text-slate-800">{totals.active}<span className="text-sm font-bold text-slate-600"> de {totals.campaigns}</span></dd></div>
              <div className={tile}><dt className="text-[11px] font-black uppercase tracking-wider text-slate-600">Agendas vinculadas</dt>
                <dd className="text-2xl font-black tabular-nums text-slate-800">{totals.agendas}</dd></div>
              <div className={tile}><dt className="text-[11px] font-black uppercase tracking-wider text-slate-600">Agendados</dt>
                <dd className="text-2xl font-black tabular-nums text-slate-800">{totals.scheduled}</dd></div>
              <div className={tile}><dt className="text-[11px] font-black uppercase tracking-wider text-slate-600">Doadores x meta</dt>
                <dd className="text-2xl font-black tabular-nums text-slate-800">{totals.attended}<span className="text-sm font-bold text-slate-600"> / {totals.goalDonors}{totals.donorsPct != null ? ` (${totals.donorsPct}%)` : ""}</span></dd></div>
            </dl>

            <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Campanhas">
              {items.map((c) => {
                const alertCount = campanhaAlerts(c, new Date()).length;
                return (
                <li key={c.id} className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5 hover:shadow-md transition-all flex flex-col justify-between gap-4">
                  <div className="min-w-0 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-black text-slate-800 text-sm sm:text-base leading-tight break-words">{c.name}</h4>
                        <p className="text-xs font-mono text-slate-600 truncate">{c.campaignCode}</p>
                      </div>
                      <CampanhaStatusBadge status={c.effectiveStatus} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className={`${badge} bg-violet-50 text-violet-800 border-violet-100 max-w-[200px] truncate`}>{CAMPAIGN_ACTION_TYPE_LABEL[c.actionType]}</span>
                      <span className={`${badge} bg-indigo-50 text-indigo-800 border-indigo-100 max-w-[180px] truncate`}>{unitName(c.unitId)}</span>
                      <span className={`${badge} bg-sky-50 text-sky-800 border-sky-100 max-w-[180px] truncate`}>{serviceName(c.serviceId)}</span>
                      {alertCount > 0 && <span className={`${badge} bg-amber-50 text-amber-900 border-amber-300`}>{alertCount} alerta{alertCount > 1 ? "s" : ""}</span>}
                    </div>
                    <p className="text-xs text-slate-600">
                      {formatDateISO(c.startsOn)} a {formatDateISO(c.endsOn)} · {c.indicators.totalAgendas} agenda{c.indicators.totalAgendas !== 1 ? "s" : ""} · {c.indicators.scheduled} agendado{c.indicators.scheduled !== 1 ? "s" : ""}
                    </p>
                    <GoalProgress label="Doadores (compareceram)" value={c.indicators.progress.donors.value} goal={c.indicators.progress.donors.goal} pct={c.indicators.progress.donors.pct} />
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100/80">
                    <Button type="button" size="sm" variant="outline" className="min-h-[44px] sm:min-h-8" onClick={() => navigate(campanhaCloneHref(c.id))} aria-label={`Duplicar campanha ${c.name}`}>
                      <Copy aria-hidden="true" /> Duplicar
                    </Button>
                    <Button type="button" size="sm" className="min-h-[44px] sm:min-h-8" onClick={() => navigate(campanhaPath(c.id))} aria-label={`Gerenciar campanha ${c.name}`}>
                      <Settings2 aria-hidden="true" /> Gerenciar
                    </Button>
                  </div>
                </li>
                );
              })}
            </ul>

            {totalPages > 1 && (
              <nav aria-label="Paginação das campanhas" className="flex items-center justify-center gap-3">
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft aria-hidden="true" /> Anterior
                </Button>
                <span className="text-sm font-bold text-slate-700" aria-live="polite">Página {data.page} de {totalPages}</span>
                <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
                  Próxima <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </div>
        ) : null}
      </AsyncBlock>
    </div>
  );
};
