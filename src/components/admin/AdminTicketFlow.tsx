import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Columns3, GitBranch, List, Loader2, RefreshCw, Search, SearchX, X } from 'lucide-react';
import { adminService, type ActiveTicketDTO, type MoveDirection } from '@/services/adminService';
import { ApiError } from '@/lib/apiClient';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAlert } from '@/hooks/useAlert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TicketFlowCard } from './TicketFlowCard';
import { TicketFlowRow } from './TicketFlowRow';
import { statusStyle } from './ticketFlowStyles';
import {
  COLUMN_PAGE_SIZE, DIRECTION_LABELS, LIST_PAGE_SIZE, REASON_MAX, SORT_LABELS, WS_REFETCH_EVENTS, buildFlowGroups, columnKey, countByStatus,
  filterTickets, loadViewMode, moveErrorMessage, nextLimit, normalizeText, operatorLosesTicket, pageView, saveViewMode, shouldRefetchOnError,
  sortActiveTickets, sortTickets, statusLabel, targetStep, validateReason, GENERIC_ERROR,
  type SortOrder, type ViewMode,
} from './ticketFlowLogic';

const selectCls =
  'min-h-[44px] sm:min-h-[36px] text-sm bg-white border border-slate-300 rounded-lg px-2.5 text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600';
const scrollCls =
  'overflow-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600';

interface Props {
  /** Unidade selecionada no filtro do Admin; undefined = "Todas Unidades". */
  selectedUnit?: number;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; tickets: ActiveTicketDTO[] };

interface Pending {
  ticket: ActiveTicketDTO;
  direction: MoveDirection;
}

const stepText = (s: { step: number; name?: string | null } | null | undefined) =>
  s ? `${s.step}${s.name ? ` · ${s.name}` : ''}` : '—';

export const AdminTicketFlow: React.FC<Props> = ({ selectedUnit }) => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState<ViewMode>(loadViewMode);
  const [sort, setSort] = useState<SortOrder>('stage');
  /** Limite de cards por coluna (chave = fluxo|etapa); sobrevive a refetch/WS, zera ao trocar de unidade. */
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [listLimit, setListLimit] = useState(LIST_PAGE_SIZE);
  const searchRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const unitRef = useRef(selectedUnit);
  const { showAlert, alertModal } = useAlert();

  const load = useCallback(async (unitId: number, silent: boolean) => {
    if (!silent) setState({ status: 'loading' });
    try {
      const tickets = await adminService.getActiveTickets(unitId);
      if (unitRef.current !== unitId) return; // unidade trocou durante o request
      setState({ status: 'ready', tickets: sortActiveTickets(tickets) });
    } catch {
      if (unitRef.current !== unitId) return;
      // Refetch silencioso que falha mantém a lista atual; só a carga inicial vira erro.
      setState((prev) => (silent && prev.status === 'ready' ? prev : { status: 'error' }));
    }
  }, []);

  useEffect(() => {
    unitRef.current = selectedUnit;
    // Expansão de colunas/lista não vale para outra unidade.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset + busca ao trocar de unidade (padrão do projeto)
    setLimits({});
    setListLimit(LIST_PAGE_SIZE);
    if (selectedUnit == null) return;
    void load(selectedUnit, false);
  }, [selectedUnit, load]);

  useWebSocket((message) => {
    if (selectedUnit != null && WS_REFETCH_EVENTS.includes(message.type)) void load(selectedUnit, true);
  });

  // Relógio único para os tempos (30 s); pausa com a aba oculta e atualiza ao voltar.
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | undefined;
    const start = () => { if (id === undefined) id = setInterval(() => setNow(Date.now()), 30000); };
    const stop = () => { if (id !== undefined) { clearInterval(id); id = undefined; } };
    const onVisibility = () => {
      if (document.hidden) stop();
      else { setNow(Date.now()); start(); }
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);

  const changeView = (mode: ViewMode) => { setView(mode); saveViewMode(mode); };

  // Atalho "/" foca a busca (ignorado ao digitar em campos ou com diálogo aberto).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (!searchRef.current) return;
      e.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const allTickets = useMemo(() => (state.status === 'ready' ? state.tickets : []), [state]);
  const hasQuery = normalizeText(search) !== '';
  const visible = useMemo(() => filterTickets(allTickets, search), [allTickets, search]);
  // "stage" já é a ordem de allTickets (filtrar preserva); só reordena para oldest/newest.
  const effectiveSort: SortOrder = view === 'kanban' && sort === 'stage' ? 'oldest' : sort;
  const displayed = useMemo(() => (effectiveSort === 'stage' ? visible : sortTickets(visible, effectiveSort)), [visible, effectiveSort]);
  const groups = useMemo(() => buildFlowGroups(allTickets, displayed, hasQuery), [allTickets, displayed, hasQuery]);
  const listPage = pageView(displayed.length, listLimit, LIST_PAGE_SIZE);
  const showFlowName = groups.length > 1;
  const statusCounts = useMemo(() => countByStatus(allTickets), [allTickets]);
  const clearSearch = () => { setSearch(''); searchRef.current?.focus(); };

  const openDialog = useCallback((ticket: ActiveTicketDTO, direction: MoveDirection) => {
    setReason('');
    setDialogError(null);
    setPending({ ticket, direction });
  }, []);

  const closeDialog = () => {
    if (submittingRef.current) return;
    setPending(null);
  };

  const confirm = async () => {
    if (!pending || submittingRef.current) return;
    const check = validateReason(reason);
    const { ticket, direction } = pending;
    if (!check.valid || ticket.current_step == null) return;
    submittingRef.current = true;
    setSubmitting(true);
    setDialogError(null);
    try {
      const res = await adminService.moveTicketStep(ticket.id, direction, ticket.current_step, check.trimmed);
      setPending(null);
      showAlert({
        type: 'success',
        title: 'Senha movida',
        description: `A senha ${ticket.ticket_number} foi movida para a etapa ${res.to_step}${res.to_step_name ? ` (${res.to_step_name})` : ''}.`,
      });
      if (selectedUnit != null) void load(selectedUnit, true);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const message = err instanceof ApiError ? moveErrorMessage(code) : GENERIC_ERROR;
      if (shouldRefetchOnError(code)) {
        setPending(null);
        showAlert({ type: 'warning', title: 'Senha atualizada', description: message });
        if (selectedUnit != null) void load(selectedUnit, true);
      } else {
        setDialogError(message);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const ready = selectedUnit != null && state.status === 'ready' && allTickets.length > 0;

  const header = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex flex-wrap items-center gap-2">
            Fluxo de senhas
            {ready && (
              <span className="rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold px-2 py-0.5 normal-case tracking-normal">
                {allTickets.length} {allTickets.length === 1 ? 'senha ativa' : 'senhas ativas'}
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Mova uma senha ativa uma etapa para frente (Pular) ou para trás (Voltar) sem usar o painel do operador.
          </p>
        </div>
        {selectedUnit != null && (
          <Button type="button" variant="outline" size="sm" onClick={() => void load(selectedUnit, false)} aria-label="Atualizar lista de senhas" className="border-slate-200 bg-white text-slate-700">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Atualizar
          </Button>
        )}
      </div>

      {ready && (
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <ul className="flex flex-wrap gap-2" aria-label="Resumo por situação">
            {Object.entries(statusCounts).map(([status, n]) => {
              const st = statusStyle(status);
              const Icon = st.icon;
              return (
                <li key={status} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${st.chip}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {statusLabel(status)}
                  <span className="rounded-full bg-white/70 px-1.5 tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-col gap-1 w-full md:w-80">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" aria-hidden="true" />
              <Input
                ref={searchRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape' && search) { e.preventDefault(); setSearch(''); } }}
                placeholder="Buscar senha, serviço, sala ou operador"
                aria-label="Buscar senha, serviço, sala ou operador"
                aria-keyshortcuts="/"
                autoComplete="off"
                className="pl-9 pr-12 bg-white border-slate-200 text-slate-800 placeholder:text-slate-500"
              />
              {search ? (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-500 outline-none"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <kbd aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-mono text-slate-500">/</kbd>
              )}
            </div>
            <p role="status" aria-live="polite" className="text-xs text-slate-600 md:text-right tabular-nums">
              {hasQuery ? `${visible.length} de ${allTickets.length} senhas` : `${allTickets.length} ${allTickets.length === 1 ? 'senha' : 'senhas'}`}
            </p>
          </div>
        </div>
      )}

      {ready && (
        <div className="flex flex-wrap items-end gap-3">
          <div role="group" aria-label="Modo de visualização" className="inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1">
            {([['kanban', 'Kanban', Columns3], ['list', 'Lista', List]] as const).map(([mode, label, Icon]) => (
              <Button
                key={mode}
                type="button"
                size="sm"
                variant={view === mode ? 'default' : 'ghost'}
                aria-pressed={view === mode}
                aria-label={`Visualização em ${label}`}
                onClick={() => changeView(mode)}
                className={`min-h-10 sm:min-h-8 ${view === mode ? '' : 'text-slate-700'}`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}
              </Button>
            ))}
          </div>
          <div>
            <label htmlFor="flow-sort" className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">Ordenar</label>
            <select id="flow-sort" className={selectCls} value={effectiveSort} onChange={(e) => setSort(e.target.value as SortOrder)}>
              {(view === 'list' ? (['stage', 'oldest', 'newest'] as const) : (['oldest', 'newest'] as const)).map((o) => (
                <option key={o} value={o}>{SORT_LABELS[o]}</option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );

  const showMore = (label: string, onClick: () => void) => (
    <Button type="button" variant="outline" size="sm" onClick={onClick} className="min-h-10 border-slate-200 bg-white text-slate-700">{label}</Button>
  );

  const panel = (children: React.ReactNode) => (
    <div className="bg-white/70 backdrop-blur-md rounded-2xl border-2 border-dashed border-slate-200 p-10 text-center">{children}</div>
  );

  let body: React.ReactNode;
  if (selectedUnit == null) {
    body = panel(
      <>
        <GitBranch className="w-10 h-10 mx-auto text-slate-400 mb-3" aria-hidden="true" />
        <h4 className="text-base font-black text-slate-800 mb-1">Selecione uma unidade</h4>
        <p className="text-sm text-slate-600">Escolha uma unidade no filtro acima para ver e mover as senhas ativas.</p>
      </>,
    );
  } else if (state.status === 'loading') {
    body = (
      <div className="flex flex-col gap-4 md:flex-row" role="status" aria-label="Carregando senhas ativas">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex-1 rounded-2xl border border-slate-200/70 bg-slate-50/60 p-3 space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        ))}
      </div>
    );
  } else if (state.status === 'error') {
    body = panel(
      <div role="alert">
        <AlertTriangle className="w-10 h-10 mx-auto text-red-500 mb-3" aria-hidden="true" />
        <h4 className="text-base font-black text-slate-800 mb-1">Não foi possível carregar as senhas</h4>
        <p className="text-sm text-slate-600 mb-4">Verifique a conexão e tente novamente.</p>
        <Button type="button" onClick={() => void load(selectedUnit, false)}>Tentar novamente</Button>
      </div>,
    );
  } else if (state.tickets.length === 0) {
    body = panel(
      <>
        <GitBranch className="w-10 h-10 mx-auto text-slate-400 mb-3" aria-hidden="true" />
        <h4 className="text-base font-black text-slate-800 mb-1">Nenhuma senha ativa</h4>
        <p className="text-sm text-slate-600">Não há senhas aguardando, chamadas ou em atendimento nesta unidade.</p>
      </>,
    );
  } else if (visible.length === 0) {
    body = panel(
      <>
        <SearchX className="w-10 h-10 mx-auto text-slate-400 mb-3" aria-hidden="true" />
        <h4 className="text-base font-black text-slate-800 mb-1">Nenhuma senha encontrada</h4>
        <p className="text-sm text-slate-600 mb-4">Nada corresponde a “{search.trim()}”. Confira o número, serviço, sala ou operador.</p>
        <Button type="button" variant="outline" onClick={clearSearch}>Limpar busca</Button>
      </>,
    );
  } else if (view === 'list') {
    body = (
      <div className="space-y-3">
        <div role="region" aria-label="Lista de senhas ativas" tabIndex={0} className={`${scrollCls} max-h-[70vh] border border-slate-200 bg-white`}>
          <Table containerClassName="overflow-visible">
            <TableCaption className="sr-only">Senhas ativas, uma por linha</TableCaption>
            <TableHeader className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
              <TableRow className="hover:bg-slate-50">
                {[
                  ['Senha', ''], ['Serviço', 'hidden sm:table-cell'], ['Situação', ''], ['Etapa', 'hidden md:table-cell'],
                  ['Tempo', ''], ['Sala / operador', 'hidden lg:table-cell'], ['Ações', 'text-right'],
                ].map(([label, cls]) => (
                  <TableHead key={label} scope="col" className={`h-9 text-xs font-black uppercase tracking-wider text-slate-600 ${cls}`}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayed.slice(0, listPage.shown).map((t) => (
                <TicketFlowRow key={t.id} ticket={t} query={search} now={now} onMove={openDialog} showFlow={showFlowName} />
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span role="status" aria-live="polite" className="tabular-nums">Mostrando {listPage.shown} de {displayed.length}</span>
          {listPage.canMore && showMore(`Mostrar mais (${listPage.remaining} restantes)`, () => setListLimit(nextLimit(listLimit, LIST_PAGE_SIZE)))}
          {listPage.canLess && showMore('Mostrar menos', () => setListLimit(LIST_PAGE_SIZE))}
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.key} aria-label={`Fluxo ${g.name}`} className="space-y-2">
            {groups.length > 1 && (
              <h4 className="text-sm font-black text-slate-700 uppercase tracking-tight">
                {g.name} <span className="font-medium normal-case text-slate-500">({g.count})</span>
              </h4>
            )}
            <div className="flex flex-col gap-4 md:flex-row md:overflow-x-auto md:pb-2">
              {g.columns.map((col) => {
                const ck = columnKey(g.key, col.step);
                const page = pageView(col.tickets.length, limits[ck], COLUMN_PAGE_SIZE, hasQuery);
                const stageName = `${col.step ?? 'sem etapa'}${col.name ? ` ${col.name}` : ''}`;
                return (
                <section
                  key={col.step ?? 'none'}
                  aria-label={`Etapa ${stageName}`}
                  className="flex max-h-[70vh] flex-col rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 md:min-w-[17rem] md:flex-1 md:max-w-sm"
                >
                  <header className="flex items-center justify-between gap-2 mb-3 shrink-0">
                    <h5 className="text-sm font-black text-slate-800 truncate">
                      {col.step != null ? <><span className="text-blue-700">{col.step}</span> · {col.name ?? 'Etapa'}</> : 'Sem etapa'}
                    </h5>
                    <span className="rounded-full bg-white border border-slate-200 px-2 text-xs font-bold text-slate-700 tabular-nums">{col.tickets.length}</span>
                  </header>
                  {col.tickets.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">Nenhuma senha nesta etapa</p>
                  ) : (
                    <div role="region" aria-label={`Senhas da etapa ${stageName}`} tabIndex={0} className={`${scrollCls} min-h-0 flex-1 pr-1`}>
                      <ul className="flex flex-col gap-3">
                        {col.tickets.slice(0, page.shown).map((t) => <TicketFlowCard key={t.id} ticket={t} query={search} now={now} onMove={openDialog} />)}
                      </ul>
                      {(page.canMore || page.canLess) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {page.canMore && showMore(`Mostrar mais (${page.remaining} restantes)`, () => setLimits((p) => ({ ...p, [ck]: nextLimit(p[ck], COLUMN_PAGE_SIZE) })))}
                          {page.canLess && showMore('Mostrar menos', () => setLimits((p) => ({ ...p, [ck]: COLUMN_PAGE_SIZE })))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  }

  const reasonCheck = validateReason(reason);
  const target = pending ? targetStep(pending.ticket, pending.direction) : null;
  const showOperatorWarning = pending ? operatorLosesTicket(pending.ticket.status) : false;

  return (
    <div className="space-y-6">
      {header}
      {body}

      <Dialog open={!!pending} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="sm:max-w-lg">
          {pending && (
            <>
              <DialogHeader>
                <DialogTitle>{DIRECTION_LABELS[pending.direction]} senha {pending.ticket.ticket_number}</DialogTitle>
                <DialogDescription>
                  Etapa {stepText({ step: pending.ticket.current_step ?? 0, name: pending.ticket.current_step_name })}
                  {' '}<span aria-hidden="true">→</span><span className="sr-only">para</span>{' '}
                  {stepText(target)}. Situação atual: {statusLabel(pending.ticket.status)}.
                </DialogDescription>
              </DialogHeader>

              {showOperatorWarning && (
                <div role="alert" className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <p>
                    {pending.ticket.operator_name || pending.ticket.room_name
                      ? `${pending.ticket.operator_name ?? 'O operador'}${pending.ticket.room_name ? ` (${pending.ticket.room_name})` : ''} perderá esta senha`
                      : 'O operador perderá esta senha'}
                    {' '}e as notas ainda não salvas serão descartadas.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="move-reason">Motivo (obrigatório)</Label>
                <Textarea
                  id="move-reason"
                  autoFocus
                  value={reason}
                  maxLength={REASON_MAX + 20}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={submitting}
                  aria-invalid={reason.length > 0 && !reasonCheck.valid}
                  aria-describedby="move-reason-help"
                  placeholder="Ex.: senha encaminhada por engano ao guichê"
                  className="min-h-24"
                />
                <div id="move-reason-help" className="flex justify-between gap-3 text-xs text-slate-600">
                  <span>Não inclua dados pessoais do paciente.</span>
                  <span className={reason.trim().length > REASON_MAX ? 'text-red-600 font-bold' : ''}>{reason.trim().length}/{REASON_MAX}</span>
                </div>
                {reason.length > 0 && reasonCheck.error && <p className="text-xs text-red-600">{reasonCheck.error}</p>}
              </div>

              {dialogError && <p role="alert" className="text-sm text-red-700 font-medium">{dialogError}</p>}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} disabled={submitting}>Cancelar</Button>
                <Button type="button" onClick={() => void confirm()} disabled={!reasonCheck.valid || submitting}>
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Confirmar
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {alertModal}
    </div>
  );
};
