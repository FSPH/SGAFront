import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, GitBranch, Loader2, RefreshCw, SearchX, X } from 'lucide-react';
import { adminService, type ActiveTicketDTO, type MoveDirection } from '@/services/adminService';
import { ApiError } from '@/lib/apiClient';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAlert } from '@/hooks/useAlert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCaption, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TicketFlowCard } from './TicketFlowCard';
import { TicketFlowRow } from './TicketFlowRow';
import { STATUS_DOT } from './ticketFlowStyles';
import {
  COLUMN_PAGE_SIZE, DIRECTION_LABELS, LIST_PAGE_SIZE, MOVE_REASONS, SORT_LABELS, UNDO_REASON, WS_REFETCH_EVENTS, buildFlowGroups, columnKey, countByStatus,
  filterTickets, loadViewMode, moveErrorMessage, nextLimit, normalizeText, operatorLosesTicket, pageView, saveViewMode, shouldRefetchOnError,
  sortActiveTickets, sortTickets, statusLabel, targetStep, validateReason, GENERIC_ERROR,
  type SortOrder, type ViewMode,
} from './ticketFlowLogic';

const pillCls = 'h-10 rounded-full border border-input bg-white px-3.5 text-[13px] font-bold text-foreground';
const scrollCls =
  'overflow-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600';

interface Props {
  /** Unidade escolhida (a lista precisa de uma unidade). */
  selectedUnit?: number;
  units?: { id?: number; name: string }[];
  services?: { id?: number; name: string; unit_id?: number | null }[];
  onUnitChange?: (id?: number) => void;
  /** Total de senhas ativas (selo ao lado do título da página). */
  onTotal?: (n: number | null) => void;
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

export const AdminTicketFlow: React.FC<Props> = ({ selectedUnit, units = [], services = [], onUnitChange, onTotal }) => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState<string>(MOVE_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState<ViewMode>(loadViewMode);
  const [sort, setSort] = useState<SortOrder>('stage');
  const [serviceFilter, setServiceFilter] = useState('');
  const [dragId, setDragId] = useState<number | null>(null);
  const [overStep, setOverStep] = useState<string | null>(null);
  /** Última movida de uma senha ainda aguardando: o "Desfazer" a devolve à etapa de origem. */
  const [undo, setUndo] = useState<{ ticketId: number; ticketNumber: string; direction: MoveDirection; toStep: number; message: string } | null>(null);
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

  useEffect(() => { onTotal?.(state.status === 'ready' ? state.tickets.length : null); }, [state, onTotal]);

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
  const hasQuery = normalizeText(search) !== '' || serviceFilter !== '';
  const scoped = useMemo(() => (serviceFilter ? allTickets.filter((t) => String(t.service_id) === serviceFilter) : allTickets), [allTickets, serviceFilter]);
  const visible = useMemo(() => filterTickets(scoped, search), [scoped, search]);
  // "stage" já é a ordem de allTickets (filtrar preserva); só reordena para oldest/newest.
  const effectiveSort: SortOrder = view === 'kanban' && sort === 'stage' ? 'oldest' : sort;
  const displayed = useMemo(() => (effectiveSort === 'stage' ? visible : sortTickets(visible, effectiveSort)), [visible, effectiveSort]);
  const groups = useMemo(() => buildFlowGroups(allTickets, displayed, hasQuery), [allTickets, displayed, hasQuery]);
  const listPage = pageView(displayed.length, listLimit, LIST_PAGE_SIZE);
  const showFlowName = groups.length > 1;
  const statusCounts = useMemo(() => countByStatus(scoped), [scoped]);
  const clearSearch = () => { setSearch(''); searchRef.current?.focus(); };

  const openDialog = useCallback((ticket: ActiveTicketDTO, direction: MoveDirection) => {
    setReason(MOVE_REASONS[0]);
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
      const message = `${ticket.ticket_number} movida de ${ticket.current_step_name ?? `etapa ${ticket.current_step}`} para ${res.to_step_name || `etapa ${res.to_step}`}.`;
      // Só dá para desfazer sem perder nada quando a senha ainda aguardava (a situação não mudou ao mover).
      setUndo(res.from_status === 'waiting' ? { ticketId: ticket.id, ticketNumber: ticket.ticket_number, direction, toStep: res.to_step, message } : null);
      if (res.from_status !== 'waiting') showAlert({ type: 'success', title: 'Senha movida', description: message });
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

  const doUndo = async () => {
    const u = undo;
    if (!u || submittingRef.current) return;
    submittingRef.current = true;
    setUndo(null);
    try {
      await adminService.moveTicketStep(u.ticketId, u.direction === 'forward' ? 'back' : 'forward', u.toStep, UNDO_REASON);
    } catch {
      showAlert({ type: 'warning', title: 'Não foi possível desfazer', description: 'A senha mudou desde a movimentação. Confira a lista.' });
    } finally {
      submittingRef.current = false;
      if (selectedUnit != null) void load(selectedUnit, true);
    }
  };

  /** Soltar um cartão numa coluna: só vizinhas (uma etapa por vez, como o back exige); abre a confirmação. */
  const dropOn = (step: number | null) => {
    const t = allTickets.find((x) => x.id === dragId);
    setDragId(null);
    setOverStep(null);
    if (!t || step == null || t.current_step === step) return;
    if (t.prev_step?.step === step) openDialog(t, 'back');
    else if (t.next_step?.step === step) openDialog(t, 'forward');
    else showAlert({ type: 'warning', title: 'Mova uma etapa por vez', description: 'Solte a senha na etapa vizinha, ou use Voltar e Pular no cartão.' });
  };

  const ready = selectedUnit != null && state.status === 'ready' && allTickets.length > 0;

  const unitServices = services.filter((sv) => sv.unit_id == null || sv.unit_id === selectedUnit);
  const header = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Unidade" className={`${pillCls} w-full sm:w-[210px]`} value={selectedUnit ?? ''}
          onChange={(e) => { onUnitChange?.(e.target.value ? Number(e.target.value) : undefined); setServiceFilter(''); }}>
          <option value="">Escolha a unidade</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <select aria-label="Serviço" className={`${pillCls} w-full sm:w-[190px]`} value={serviceFilter} disabled={selectedUnit == null} onChange={(e) => setServiceFilter(e.target.value)}>
          <option value="">Todos os serviços</option>
          {unitServices.map((sv) => <option key={sv.id} value={sv.id}>{sv.name}</option>)}
        </select>
        <div className="relative min-w-[220px] flex-1">
          <input
            ref={searchRef}
            type="text"
            value={search}
            disabled={!ready}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && search) { e.preventDefault(); setSearch(''); } }}
            placeholder="Buscar senha, serviço, sala ou operador"
            aria-label="Buscar senha, serviço, sala ou operador"
            aria-keyshortcuts="/"
            autoComplete="off"
            className="h-10 w-full rounded-full border border-input bg-white px-4 pr-10 text-[13px] disabled:opacity-60"
          />
          {search && (
            <button type="button" onClick={clearSearch} aria-label="Limpar busca"
              className="absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-primary outline-none">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {ready && (
          <div role="group" aria-label="Modo de visualização" className="ml-auto flex rounded-full border border-input bg-white p-[3px]">
            {([['kanban', 'Kanban'], ['list', 'Lista']] as const).map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={view === mode} aria-label={`Visualização em ${label}`} onClick={() => changeView(mode)}
                className={`h-8 rounded-full px-3.5 text-[13px] font-bold ${view === mode ? 'bg-primary text-primary-foreground' : 'text-slate-700'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {ready && (
        <div className="grid items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          <div>
            <Button type="button" variant="outline" onClick={() => selectedUnit != null && void load(selectedUnit, false)} aria-label="Atualizar lista de senhas" className="h-10 rounded-full border-input bg-white font-bold text-foreground">
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Atualizar
            </Button>
          </div>
          <ul className="flex flex-wrap justify-center gap-2" aria-label="Resumo por situação">
            {Object.entries(statusCounts).map(([status, n]) => (
              <li key={status} className="flex h-[34px] items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-[13px] font-bold">
                <span aria-hidden="true" className={`size-2 rounded-full ${(STATUS_DOT[status] ?? STATUS_DOT.waiting).dot}`} />
                {statusLabel(status)}
                <span className="tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col items-end gap-1">
            <label htmlFor="flow-sort" className="sr-only">Ordenar</label>
            <select id="flow-sort" className={pillCls} value={effectiveSort} onChange={(e) => setSort(e.target.value as SortOrder)}>
              {(view === 'list' ? (['stage', 'oldest', 'newest'] as const) : (['oldest', 'newest'] as const)).map((o) => (
                <option key={o} value={o}>{SORT_LABELS[o]}</option>
              ))}
            </select>
            <p role="status" aria-live="polite" className="text-xs text-muted-foreground tabular-nums">
              {hasQuery ? `${visible.length} de ${allTickets.length} senhas` : `${allTickets.length} ${allTickets.length === 1 ? 'senha' : 'senhas'}`}
            </p>
          </div>
        </div>
      )}

      {undo && (
        <div role="status" className="flex items-center gap-2.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-[13.5px] text-white">
          <span aria-hidden="true" className="text-green-400">✓</span>
          <span className="flex-1">{undo.message}</span>
          <button type="button" onClick={() => void doUndo()} className="h-[30px] rounded-full border border-slate-500 px-3.5 text-[12.5px] font-bold">Desfazer</button>
          <button type="button" aria-label="Fechar aviso" onClick={() => setUndo(null)} className="size-[30px] rounded-full text-base text-slate-300">×</button>
        </div>
      )}
    </div>
  );

  const showMore = (label: string, onClick: () => void) => (
    <Button type="button" variant="outline" size="sm" onClick={onClick} className="min-h-10 rounded-full border-input bg-white font-bold text-foreground">{label}</Button>
  );

  const panel = (children: React.ReactNode) => (
    <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-10 text-center">{children}</div>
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
        <div role="region" aria-label="Lista de senhas ativas" tabIndex={0} className={`${scrollCls} max-h-[70vh] rounded-[14px] border border-border bg-card px-3`}>
          <Table containerClassName="overflow-visible">
            <TableCaption className="sr-only">Senhas ativas, uma por linha</TableCaption>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="hover:bg-card">
                {[
                  ['Senha', ''], ['Serviço', 'hidden sm:table-cell'], ['Situação', ''], ['Etapa', 'hidden md:table-cell'],
                  ['Tempo', ''], ['Sala / operador', 'hidden lg:table-cell'], ['Ações', 'text-right'],
                ].map(([label, cls]) => (
                  <TableHead key={label} scope="col" className={`h-10 ${cls}`}>{label}</TableHead>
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
              <h4 className="text-sm font-extrabold text-slate-700">
                {g.name} <span className="font-medium text-slate-500">({g.count})</span>
              </h4>
            )}
            <div className="grid grid-cols-1 items-stretch gap-3.5 md:grid-cols-3">
              {g.columns.map((col) => {
                const ck = columnKey(g.key, col.step);
                const page = pageView(col.tickets.length, limits[ck], COLUMN_PAGE_SIZE, hasQuery);
                const stageName = `${col.step ?? 'sem etapa'}${col.name ? ` ${col.name}` : ''}`;
                const dragging = dragId != null ? allTickets.find((x) => x.id === dragId) : undefined;
                const isTarget = !!dragging && col.step != null && dragging.current_step !== col.step;
                const isOver = isTarget && overStep === ck;
                return (
                <section
                  key={col.step ?? 'none'}
                  aria-label={`Etapa ${stageName}`}
                  onDragOver={(e) => { if (!isTarget) return; e.preventDefault(); if (overStep !== ck) setOverStep(ck); }}
                  onDrop={(e) => { e.preventDefault(); dropOn(col.step); }}
                  className={`flex max-h-[70vh] min-h-[220px] flex-col gap-2.5 rounded-2xl p-3 transition-colors ${isOver ? 'bg-accent outline outline-2 outline-primary' : 'bg-[#EEF2F7]'}`}
                >
                  <header className="flex shrink-0 items-center justify-between gap-2 px-1.5 py-1">
                    <h5 className="truncate text-sm font-extrabold">
                      {col.step != null ? `Etapa ${col.step}: ${col.name ?? 'Etapa'}` : 'Sem etapa'}
                    </h5>
                    <span className="text-sm font-extrabold text-muted-foreground tabular-nums">{col.tickets.length}</span>
                  </header>
                  {isTarget && (
                    <div className={`rounded-xl border-2 border-dashed p-3.5 text-center text-[13px] font-bold ${isOver ? 'border-primary bg-white text-secondary-foreground' : 'border-slate-300 text-slate-500'}`}>
                      {isOver ? `Solte para mover para ${col.name ?? `etapa ${col.step}`}` : 'Arraste até aqui'}
                    </div>
                  )}
                  {col.tickets.length === 0 ? (
                    <p className="px-2 py-[18px] text-center text-[12.5px] text-slate-500">Nenhuma senha nesta etapa.</p>
                  ) : (
                    <div role="region" aria-label={`Senhas da etapa ${stageName}`} tabIndex={0} className={`${scrollCls} min-h-0 flex-1 pr-1`}>
                      <ul className="flex flex-col gap-2.5">
                        {col.tickets.slice(0, page.shown).map((t) => (
                          <TicketFlowCard key={t.id} ticket={t} query={search} now={now} onMove={openDialog} dragging={dragId === t.id}
                            onDragStart={() => setDragId(t.id)} onDragEnd={() => { setDragId(null); setOverStep(null); }} />
                        ))}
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
        <DialogContent className="rounded-[18px] p-[22px] sm:max-w-[460px]">
          {pending && (
            <>
              <DialogHeader className="text-left">
                <DialogTitle className="text-lg font-extrabold">
                  {DIRECTION_LABELS[pending.direction]} {pending.ticket.ticket_number} para {target?.name || `etapa ${target?.step ?? ''}`}?
                </DialogTitle>
                <DialogDescription className="text-sm leading-relaxed text-slate-700">
                  Da etapa {stepText({ step: pending.ticket.current_step ?? 0, name: pending.ticket.current_step_name })}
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
                    {' '}e as notas ainda não salvas serão descartadas. Ao mover, esse atendimento é encerrado e a senha entra como Aguardando na nova etapa.
                  </p>
                </div>
              )}

              <label htmlFor="move-reason" className="flex flex-col gap-1 text-[12.5px] font-bold text-slate-700">
                Motivo (fica no histórico)
                <select id="move-reason" value={reason} disabled={submitting} onChange={(e) => setReason(e.target.value)}
                  className="h-10 rounded-[10px] border border-input bg-white px-3 text-[13.5px] font-normal text-foreground">
                  {MOVE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>

              {dialogError && <p role="alert" className="text-sm text-red-700 font-medium">{dialogError}</p>}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} disabled={submitting} className="h-10 rounded-full font-bold">Cancelar</Button>
                <Button type="button" onClick={() => void confirm()} disabled={!reasonCheck.valid || submitting} className="h-10 rounded-full font-bold">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Mover senha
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
