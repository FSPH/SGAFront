import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, Building2, CalendarCheck, HeartPulse, Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import type { PublicAgendaListItem, PublicFilters } from "@/shared/captacao";
import { describeReadError } from "./agendarLogic";
import { cardCls, inputCls, labelCls, primaryBtn, secondaryBtn } from "./styles";

const PAGE_SIZE = 12;

/**
 * Página pública em dois passos: 1) escolher o serviço; 2) ver as agendas daquele serviço (`?servico=<id>`, então o
 * "voltar" do navegador funciona). Filtro de unidade no passo 2.
 */
export const AgendarLista: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<PublicFilters | null>(null);
  const [filtersError, setFiltersError] = useState(false);
  const [unitId, setUnitId] = useState("");

  const rawService = searchParams.get("servico") ?? "";
  // Parâmetro que não é um serviço conhecido (link velho/forjado) volta para a escolha de serviços.
  const knownService = filters?.services.find((s) => String(s.id) === rawService) ?? null;
  const serviceId = knownService ? rawService : "";
  const selectedService = filters?.services.find((s) => String(s.id) === serviceId) ?? null;
  const choosingService = !filtersError && filters != null && !serviceId;

  const [agendas, setAgendas] = useState<PublicAgendaListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  /** Ignora respostas de uma consulta antiga quando o filtro muda no meio do caminho. */
  const requestId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    captacaoPublicService.getFilters()
      .then((f) => { if (!cancelled) setFilters(f); })
      .catch(() => { if (!cancelled) setFiltersError(true); });
    return () => { cancelled = true; };
  }, []);

  const params = useCallback(() => ({
    serviceId: serviceId ? Number(serviceId) : undefined,
    unitId: unitId ? Number(unitId) : undefined,
    limit: PAGE_SIZE,
  }), [serviceId, unitId]);

  const ready = filtersError || (filters != null && Boolean(serviceId));

  const load = useCallback(async () => {
    if (!ready) return;
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setMoreError(null);
    try {
      const page = await captacaoPublicService.listAgendas(params());
      if (id !== requestId.current) return;
      setAgendas(page.agendas);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (id !== requestId.current) return;
      setError(describeReadError(e, "Não foi possível carregar as agendas."));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [params, ready]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await captacaoPublicService.listAgendas({ ...params(), cursor: nextCursor });
      if (id !== requestId.current) return;
      setAgendas((prev) => [...prev, ...page.agendas.filter((a) => !prev.some((p) => p.slug === a.slug))]);
      setNextCursor(page.nextCursor);
    } catch (e) {
      if (id === requestId.current) setMoreError(describeReadError(e, "Não foi possível carregar mais agendas."));
    } finally {
      setLoadingMore(false);
    }
  };

  const hasFilters = Boolean(unitId);
  const clearFilters = () => setUnitId("");
  const showFilters = !filtersError && filters != null && (filters.units.length > 1 || hasFilters);
  
  return (
    <div className="space-y-5">
      {choosingService && (
        <section aria-labelledby="agendar-servicos">
          <h2 id="agendar-servicos" className="text-lg font-black text-slate-800 mb-3">Escolha o serviço</h2>
          {filters.services.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-emerald-200/70 bg-white/60 p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-3">
                <CalendarCheck className="w-8 h-8 text-emerald-700" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-black text-slate-800">Nenhuma agenda aberta no momento</h3>
              <p className="text-slate-600 text-sm mt-1">Novos horários são publicados com frequência. Volte em breve.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-label="Serviços disponíveis">
              {filters.services.map((sv) => (
                <li key={sv.id}>
                  <Link
                    to={`/agendar?servico=${sv.id}`}
                    className={`${cardCls} p-5 flex items-center justify-between gap-3 hover:shadow-md hover:border-emerald-300 transition-all min-h-[44px]`}
                    aria-label={`Ver agendas de ${sv.name}`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-11 h-11 shrink-0 rounded-full bg-sky-50 border border-sky-100 flex items-center justify-center">
                        <HeartPulse className="w-5 h-5 text-sky-700" aria-hidden="true" />
                      </span>
                      <span className="font-black text-slate-800 break-words">{sv.name}</span>
                    </span>
                    <ArrowRight className="w-5 h-5 shrink-0 text-emerald-700" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!choosingService && (
        <>
          {selectedService && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-black text-slate-800 break-words">{selectedService.name}</h2>
              <Link to="/agendar" className={secondaryBtn}>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Todos os serviços
              </Link>
            </div>
          )}
          {showFilters && (
            <div role="search" aria-label="Filtrar agendas" className={`${cardCls} p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end`}>
              <div>
                <label htmlFor="agendar-f-unit" className={labelCls}>Unidade</label>
                <select id="agendar-f-unit" className={inputCls} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  <option value="">Todas as unidades</option>
                  {filters.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              {hasFilters && <button type="button" className={secondaryBtn} onClick={clearFilters}>Limpar filtros</button>}
            </div>
          )}
      <p className="sr-only" role="status" aria-live="polite">
        {!loading && !error ? `${agendas.length} ${agendas.length === 1 ? "agenda encontrada" : "agendas encontradas"}` : ""}
      </p>

      <AsyncBlock
        loading={loading}
        error={error}
        onRetry={() => void load()}
        skeletonClassName="h-40"
      >
        {agendas.length === 0 ? (
          hasFilters ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-700 space-y-3">
              <p>Nenhuma agenda para a unidade selecionada.</p>
              <button type="button" className={secondaryBtn} onClick={clearFilters}>Limpar filtros</button>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-emerald-200/70 bg-white/60 p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 flex items-center justify-center mb-3">
                <CalendarCheck className="w-8 h-8 text-emerald-700" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-black text-slate-800">Nenhuma agenda aberta no momento</h2>
              <p className="text-slate-600 text-sm mt-1">Novos horários são publicados com frequência. Volte em breve.</p>
            </div>
          )
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Agendas disponíveis">
            {agendas.map((a) => (
              <li key={a.slug} className={`${cardCls} p-4 sm:p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow`}>
                <div className="min-w-0 space-y-2">
                  <h2 className="font-black text-slate-800 text-base leading-tight break-words">{a.name}</h2>
                  {a.description && <p className="text-sm text-slate-600 line-clamp-3 whitespace-pre-line">{a.description}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {a.service && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-100 max-w-full">
                        <HeartPulse className="w-3 h-3 shrink-0" aria-hidden="true" /><span className="truncate">{a.service.name}</span>
                      </span>
                    )}
                    {a.unit && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-100 max-w-full">
                        <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" /><span className="truncate">{a.unit.name}</span>
                      </span>
                    )}
                  </div>
                </div>
                <Link to={`/agendar/${encodeURIComponent(a.slug)}`} className={`${primaryBtn} w-full sm:w-auto sm:self-end`} aria-label={`Agendar: ${a.name}`}>
                  Agendar <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncBlock>

      {!loading && !error && nextCursor && (
        <div className="flex flex-col items-center gap-2">
          <button type="button" className={secondaryBtn} onClick={() => void loadMore()} disabled={loadingMore}>
            {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
            {loadingMore ? "Carregando…" : "Carregar mais agendas"}
          </button>
          {moreError && <p role="alert" className="text-sm font-bold text-red-700">{moreError}</p>}
        </div>
      )}
      {loadingMore && <Skeleton className="h-24 w-full" aria-hidden="true" />}
        </>
      )}
    </div>
  );
};
