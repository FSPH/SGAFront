import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, ArrowRight, CalendarCheck, Loader2, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import type { PublicAgendaListItem, PublicFilters } from "@/shared/captacao";
import { describeReadError, groupByCategory } from "./agendarLogic";
import { usePublicPage } from "./PublicPageContext";
import { cardCls, inputCls, labelCls, primaryBtn, secondaryBtn } from "./styles";

const PAGE_SIZE = 12;

/**
 * Página pública em dois passos: 1) escolher o serviço; 2) ver as agendas daquele serviço (`?servico=<id>`, então o
 * "voltar" do navegador funciona). Filtro de unidade no passo 2.
 */
export const AgendarLista: React.FC = () => {
  const { page } = usePublicPage();
  const [cat, setCat] = useState("todas");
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
  const groups = groupByCategory(agendas);
  const shownGroups = groups.filter((g) => cat === "todas" || g.key === cat);
  const emptyText = page.emptyMessage || "Novos horários são publicados com frequência. Volte em breve.";

  if (!page.published) {
    return (
      <div role="status" className="rounded-2xl border-2 border-dashed border-border bg-white p-10 text-center">
        <h2 className="text-lg font-extrabold">Agendamento temporariamente indisponível</h2>
        <p className="mt-1 text-sm text-slate-600">No momento a página de agendamento está fora do ar. Volte em breve.</p>
      </div>
    );
  }

  const agendaCard = (a: PublicAgendaListItem) => (
    <li key={a.slug} className={`${cardCls} flex flex-col justify-between gap-4 p-4 shadow-[0_4px_14px_rgba(15,23,42,0.06)] sm:p-5`}>
      <div className="min-w-0 space-y-2">
        <h3 className="break-words text-[19px] font-extrabold leading-tight tracking-[-0.01em]">{a.name}</h3>
        {a.description && <p className="line-clamp-3 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">{a.description}</p>}
        <div className="flex flex-wrap gap-1.5">
          {a.service && <span className="max-w-full truncate rounded-full border border-[#BFDBFE] bg-[#EAF1FF] px-2.5 py-1 text-xs font-bold text-[#1E3A8A]">{a.service.name}</span>}
          {a.unit && <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700"><MapPin className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{a.unit.name}</span></span>}
        </div>
      </div>
      <Link to={`/agendar/${encodeURIComponent(a.slug)}`} className={`${primaryBtn} w-full sm:w-auto sm:self-end`} aria-label={`Agendar: ${a.name}`}>
        Agendar <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </li>
  );

  return (
    <div className="space-y-5">
      {choosingService && (
        <section aria-labelledby="agendar-servicos">
          <h2 id="agendar-servicos" className="mb-3 text-[17px] font-extrabold">Escolha o serviço</h2>
          {filters.services.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-accent"><CalendarCheck className="size-8 text-primary" aria-hidden="true" /></div>
              <h3 className="text-lg font-extrabold">Nenhuma agenda aberta no momento</h3>
              <p className="mt-1 text-sm text-slate-600">{emptyText}</p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Serviços disponíveis">
              {filters.services.map((sv) => (
                <li key={sv.id}>
                  <Link to={`/agendar?servico=${sv.id}`} className={`${cardCls} flex min-h-[44px] items-center gap-3.5 p-[18px] transition-shadow hover:shadow-md`} aria-label={`Ver agendas de ${sv.name}`}>
                    <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-primary text-sm font-extrabold text-white">{sv.name.slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1 break-words text-base font-extrabold">{sv.name}</span>
                    <ArrowRight className="size-5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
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
              <h2 className="break-words text-[17px] font-extrabold">{selectedService.name}</h2>
              <Link to="/agendar" className={secondaryBtn}><ArrowLeft className="size-4" aria-hidden="true" /> Todos os serviços</Link>
            </div>
          )}
          {showFilters && (
            <div role="search" aria-label="Filtrar agendas" className={`${cardCls} grid grid-cols-1 items-end gap-3 p-3 sm:grid-cols-[1fr_auto] sm:p-3.5`}>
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

          <AsyncBlock loading={loading} error={error} onRetry={() => void load()} skeletonClassName="h-40">
            {agendas.length === 0 ? (
              hasFilters ? (
                <div className="space-y-3 rounded-2xl border border-dashed border-input bg-white p-8 text-center text-sm text-slate-700">
                  <p>Nenhuma agenda para a unidade selecionada.</p>
                  <button type="button" className={secondaryBtn} onClick={clearFilters}>Limpar filtros</button>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-dashed border-border bg-white p-10 text-center">
                  <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-accent"><CalendarCheck className="size-8 text-primary" aria-hidden="true" /></div>
                  <h2 className="text-lg font-extrabold">Nenhuma agenda aberta no momento</h2>
                  <p className="mt-1 text-sm text-slate-600">{emptyText}</p>
                </div>
              )
            ) : (
              <div className="space-y-4">
                {groups.length > 1 && (
                  <div role="radiogroup" aria-label="Categoria" className="flex flex-wrap gap-2">
                    {[{ key: "todas", name: "Todas", count: agendas.length }, ...groups.map((g) => ({ key: g.key, name: g.name, count: g.items.length }))].map((c) => {
                      const on = cat === c.key;
                      return (
                        <button key={c.key} type="button" role="radio" aria-checked={on} onClick={() => setCat(c.key)}
                          className={`flex h-[38px] items-center gap-2 rounded-full px-3.5 text-[13.5px] font-bold ${on ? "border-2 border-primary bg-[#EAF1FF] text-[#1D4ED8]" : "border border-input bg-white text-slate-700"}`}>
                          {c.name}<span className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11.5px] font-extrabold ${on ? "bg-primary text-white" : "bg-slate-100 text-slate-600"}`}>{c.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {shownGroups.map((g) => (
                  <section key={g.key} aria-labelledby={`grp-${g.key}`} className="space-y-2.5">
                    {groups.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] ${g.campaign ? "bg-[#EAF1FF] text-[#1D4ED8]" : "bg-slate-100 text-slate-600"}`}>{g.campaign ? "Campanha" : "Permanente"}</span>
                        <h2 id={`grp-${g.key}`} className="text-[17px] font-extrabold">{g.name}</h2>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-extrabold text-slate-600">{g.items.length} {g.items.length === 1 ? "agenda" : "agendas"}</span>
                        {g.description && <span className="basis-full text-[13px] text-slate-600">{g.description}</span>}
                      </div>
                    )}
                    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label={groups.length > 1 ? `Agendas: ${g.name}` : "Agendas disponíveis"}>
                      {g.items.map(agendaCard)}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </AsyncBlock>

          {!loading && !error && nextCursor && (
            <div className="flex flex-col items-center gap-2">
              <button type="button" className={secondaryBtn} onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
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
