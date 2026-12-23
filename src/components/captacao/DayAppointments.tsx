import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Clock, List, RotateCw, Search, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import type { Unit } from "@/services/adminService";
import { captacaoService, type AttendanceTicket } from "@/services/captacaoService";
import {
  APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUSES, type AdminDayAppointmentItem, type AdminDayAppointmentPage, type AppointmentStatus,
  type AttendanceStatus,
} from "@/shared/captacao";
import { AppointmentDetailDialog, CpfText, DonorCell, StatusPill } from "./AppointmentsPanel";
import { arrivalNotice } from "./arrivalTiming";
import { attendanceErrorMessage, formatTime, todayKey } from "./captacaoLogic";
import { smallLabelCls } from "./fieldStyles";
import { CalendarView } from "./calendar/CalendarView";
import { TicketIssuedDialog } from "./TicketIssuedDialog";

const PAGE_SIZE = 20;
const VIEW_KEY = "captacao:dayView";
type DayView = "list" | "calendar";

/** Preferência de visualização (só "list"/"calendar"; sem dado pessoal). */
const readView = (): DayView => {
  try { return localStorage.getItem(VIEW_KEY) === "calendar" ? "calendar" : "list"; } catch { return "list"; }
};

interface DayAppointmentsProps {
  units: Unit[];
  /** Nível gestão: data livre, detalhe e "Faltou". Atendimento: só hoje e check-in. */
  canManage: boolean;
  /** Recepção: imprime a senha automaticamente no check-in (padrão: só o botão Imprimir). */
  autoPrintTicket?: boolean;
  /** Recepção: selo (sem bloquear) quando o AGENDADO chega a mais de 60 min do horário marcado, só no dia de hoje. */
  arrivalWarning?: boolean;
  /** Recepção: foca o campo de busca ao montar (teclado físico). */
  autoFocusSearch?: boolean;
}

/** Quadros de resumo: cada um filtra a lista pela situação (clicar de novo limpa o filtro). */
const COUNTERS: { label: string; status: AppointmentStatus }[] = [
  { label: "Agendados", status: "AGENDADO" },
  { label: "Compareceram", status: "COMPARECEU" },
  { label: "Pendentes de confirmação", status: "PENDENTE_CONFIRMACAO" },
  { label: "Faltou", status: "FALTOU" },
];

/** Selo de chegada fora do horário: ícone + texto (não depende de cor). Só informa; o check-in continua liberado. */
const ArrivalBadge: React.FC<{ slotStart: string }> = ({ slotStart }) => {
  const notice = arrivalNotice(slotStart, new Date());
  if (!notice) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-sm font-black text-amber-900">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {notice.text}
    </span>
  );
};

/** "Agendados do dia": todos os agendamentos do dia por horário, com check-in manual (marca COMPARECEU). */
export const DayAppointments: React.FC<DayAppointmentsProps> = ({ units, canManage, autoPrintTicket = false, arrivalWarning = false, autoFocusSearch = false }) => {
  const [date, setDate] = useState(() => todayKey());
  const [unitId, setUnitId] = useState("");
  const [status, setStatus] = useState<AppointmentStatus | "">("");
  const [draftQ, setDraftQ] = useState("");
  /** Termo aplicado (vai só no corpo do POST, nunca na URL). */
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [storedView, setView] = useState<DayView>(readView);
  /** O calendário serve para escolher a data: o nível Atendimento só vê hoje, então só tem a lista. */
  const view: DayView = canManage ? storedView : "list";
  const [data, setData] = useState<AdminDayAppointmentPage | null>(null);
  /** Contagem por situação da última carga SEM filtro de situação (com filtro ativo, os outros quadros manteriam 0). */
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: number; timezone: string } | null>(null);
  /** Incrementa para o calendário recarregar o período visível. */
  const [calendarTick, setCalendarTick] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [issued, setIssued] = useState<{ ticket: AttendanceTicket; donorName: string | null } | null>(null);
  const { showAlert, alertModal } = useAlert();
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocusSearch) searchRef.current?.focus(); }, [autoFocusSearch]);
  // Recepção (desktop/tablet com fila): alvos de 44px também a partir de sm.
  const inputCls = "h-10 w-full rounded-full border border-input bg-white px-4 text-[13px] font-bold text-foreground";
  const touchCls = "h-10 rounded-full font-bold";

  const load = useCallback(async () => {
    if (view === "calendar") return; // o calendário carrega o próprio período
    setLoading(true);
    setError(null);
    const filters = { date: canManage ? date || undefined : undefined, unitId: unitId ? Number(unitId) : undefined, status: status || undefined, page, limit: PAGE_SIZE };
    try {
      const res = q ? await captacaoService.searchDayAppointments(q, filters) : await captacaoService.listDayAppointments(filters);
      setData(res);
      if (!status) {
        const next: Record<string, number> = {};
        for (const a of res.items) next[a.status] = (next[a.status] ?? 0) + 1;
        setCounts(next);
      }
    } catch (e) {
      setError(attendanceErrorMessage(e, "Não foi possível carregar os agendamentos do dia."));
    } finally {
      setLoading(false);
    }
  }, [view, canManage, date, unitId, status, q, page]);

  /** Recarrega a visão ativa (lista paginada ou período do calendário). */
  const refresh = useCallback(async () => {
    if (view === "calendar") setCalendarTick((t) => t + 1); else await load();
  }, [view, load]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const isToday = !canManage || date === todayKey();
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? `Unidade #${id}`;

  const mark = async (a: AdminDayAppointmentItem, s: AttendanceStatus) => {
    setBusyId(a.id);
    try {
      const result = await captacaoService.setAttendance(a.id, s);
      if (s === "COMPARECEU" && result.ticket) {
        // A senha é o resultado principal do check-in: o modal substitui o alerta simples.
        setIssued({ ticket: result.ticket, donorName: a.donorName });
      } else {
        showAlert({ title: s === "COMPARECEU" ? "Check-in feito" : "Falta registrada", description: `${a.donorName ?? "Doador"}: ${APPOINTMENT_STATUS_LABEL[s]}.`, type: "success" });
      }
      await refresh();
    } catch (e) {
      showAlert({ title: "Não foi possível registrar", description: attendanceErrorMessage(e), type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const changeView = (v: DayView) => {
    setView(v);
    setPage(1);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* preferência é opcional */ }
  };

  /** Ações de um agendamento (iguais na lista e no calendário). */
  const renderActions = (a: AdminDayAppointmentItem) => (
    <>
      {a.status === "PENDENTE_CONFIRMACAO" && (
        <p className="flex items-center gap-1 text-xs text-violet-800 max-w-[220px]">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Aguardando confirmação do doador: check-in indisponível.
        </p>
      )}
      {a.status === "AGENDADO" && !a.anonymized && (
        <>
          <Button type="button" className="h-8 rounded-full bg-primary px-3.5 text-[12.5px] font-bold text-primary-foreground hover:bg-primary/90"
            disabled={busyId !== null} onClick={() => void mark(a, "COMPARECEU")} aria-label={`Fazer check-in de ${a.donorName ?? "doador"}`}>
            <UserCheck aria-hidden="true" /> Check-in
          </Button>
          <Button type="button" variant="outline" className="h-8 rounded-full px-3 text-[12.5px] font-bold" disabled={busyId !== null}
            onClick={() => void mark(a, "FALTOU")} aria-label={`Registrar falta de ${a.donorName ?? "doador"}`}>
            <UserX aria-hidden="true" /> Faltou
          </Button>
        </>
      )}
      {canManage && <Button type="button" variant="outline" className="h-8 rounded-full px-3 text-[12.5px] font-bold" onClick={() => setDetail({ id: a.id, timezone: a.agendaTimezone })}
        aria-label={`Detalhes do agendamento das ${formatTime(a.slotStart, a.agendaTimezone)} de ${a.donorName ?? "doador"}`}>
        Detalhes
      </Button>}
    </>
  );

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQ(draftQ.trim());
    setPage(1);
  };

  const GRID = "lg:grid lg:grid-cols-[0.6fr_1.6fr_1fr_1.6fr_1fr_1.6fr] lg:gap-2.5";

  return (
    <div className="space-y-4">
      {data && view === "list" && (
        <div aria-label="Resumo por situação" role="group" className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {COUNTERS.map((c) => {
            const on = status === c.status;
            return (
              <button key={c.label} type="button" aria-pressed={on} onClick={() => { setStatus(on ? "" : c.status); setPage(1); }}
                className={`flex items-center justify-between rounded-[14px] px-4 py-3.5 text-left ${on ? "border-2 border-primary bg-accent/60" : "border border-border bg-card"}`}>
                <span className="text-[13px] font-bold text-muted-foreground">{c.label}</span>
                <strong className="text-[26px] tabular-nums">{counts[c.status] ?? 0}</strong>
              </button>
            );
          })}
          {data.total > data.items.length && <p className="col-span-full text-xs text-muted-foreground">Contagem desta página ({data.items.length} de {data.total}). Clique num quadro para filtrar a lista por essa situação.</p>}
        </div>
      )}

      <div role="search" aria-label="Filtrar agendados do dia" className="flex flex-wrap items-end gap-2.5">
        {canManage && view === "list" ? (
          <div className="w-44">
            <label htmlFor="day-date" className={smallLabelCls}>Data</label>
            {/* required + fallback: apagar a data volta para hoje (o back trata "sem data" como hoje, mas a tela precisa refletir). */}
            <input id="day-date" type="date" required className={inputCls} value={date}
              onChange={(e) => resetPage(setDate)(e.target.value || todayKey())} />
          </div>
        ) : !canManage ? (
          <div className="w-44">
            <span className={smallLabelCls}>Data</span>
            <p className="flex h-10 items-center text-sm font-extrabold">Hoje</p>
          </div>
        ) : null}
        <div className="w-48">
          <label htmlFor="day-unit" className="sr-only">Unidade</label>
          <select id="day-unit" className={inputCls} value={unitId} onChange={(e) => resetPage(setUnitId)(e.target.value)}>
            <option value="">Todas as unidades</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="w-52">
          <label htmlFor="day-status" className="sr-only">Situação</label>
          <select id="day-status" className={inputCls} value={status} onChange={(e) => resetPage(setStatus)(e.target.value as AppointmentStatus | "")}>
            <option value="">Todas as situações</option>
            {APPOINTMENT_STATUSES.map((s) => <option key={s} value={s}>{APPOINTMENT_STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <form onSubmit={submitSearch} className="flex min-w-[240px] flex-1 items-end gap-2">
          <div className="flex-1">
            <label htmlFor="day-q" className="sr-only">Nome, CPF ou e-mail</label>
            <input id="day-q" ref={searchRef} type="search" className={inputCls} placeholder="Nome, CPF ou e-mail" value={draftQ} maxLength={100} autoComplete="off" onChange={(e) => setDraftQ(e.target.value)} />
          </div>
          <Button type="submit" className={`${touchCls} bg-slate-900 px-[18px] text-white hover:bg-slate-800`}><Search aria-hidden="true" /> Buscar</Button>
          {q && (
            <Button type="button" variant="ghost" className={touchCls} onClick={() => { setDraftQ(""); setQ(""); setPage(1); }}>Limpar busca</Button>
          )}
        </form>
        <Button type="button" variant="outline" className={touchCls} onClick={() => void refresh()} disabled={loading && view === "list"}>
          <RotateCw aria-hidden="true" /> Atualizar
        </Button>
        {canManage && <div role="group" aria-label="Forma de visualização" className="flex rounded-full border border-input bg-white p-[3px]">
          {([["list", "Lista", List], ["calendar", "Calendário", CalendarDays]] as const).map(([v, label, Icon]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => changeView(v)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors ${view === v ? "bg-primary text-primary-foreground" : "text-slate-700 hover:bg-muted"}`}>
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>}
      </div>

      {view === "calendar" ? (
        <CalendarView initialDate={date} unitId={unitId} status={status} q={q} reloadToken={calendarTick} unitName={unitName} renderActions={renderActions} />
      ) : (
        <div className="min-w-0 flex-1 space-y-4">
      <AsyncBlock loading={loading} error={error} onRetry={load} skeletonClassName="h-48" empty={!!data && data.items.length === 0}
        emptyText={isToday && !unitId && !status && !q ? "Nenhum agendamento hoje." : "Nenhum agendamento para os filtros selecionados."}>
        <section aria-label="Agendados do dia" className="rounded-[14px] border border-border bg-card px-4 pb-2.5 pt-1.5">
          <div aria-hidden="true" className={`hidden py-3 text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 ${GRID}`}>
            <span>Horário</span><span>Usuário</span><span>CPF</span><span>Agenda</span><span>Situação</span><span />
          </div>
          <ul aria-label="Agendados do dia" className="flex flex-col">
            {data?.items.map((a) => (
              <li key={a.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 py-2.5 text-[13.5px] first:border-t-0 lg:items-center ${GRID}`}>
                <p className="w-16 font-extrabold tabular-nums lg:w-auto">{formatTime(a.slotStart, a.agendaTimezone)}</p>
                <div className="min-w-0 flex-1 basis-48 lg:basis-auto"><DonorCell item={a} /></div>
                <p className="font-mono text-xs text-slate-600"><span className="sr-only">CPF </span><CpfText item={a} /></p>
                <p className="min-w-0 truncate text-xs text-slate-700">{a.agendaName} · {unitName(a.unitId)}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={a.status} />
                  {arrivalWarning && isToday && a.status === "AGENDADO" && <ArrivalBadge slotStart={a.slotStart} />}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 lg:ml-0">{renderActions(a)}</div>
              </li>
            ))}
          </ul>
        </section>
        <nav aria-label="Paginação dos agendados do dia" className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <p className="text-xs text-muted-foreground">{data?.total ?? 0} agendamento(s) · página {page} de {pages}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
            <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      </AsyncBlock>
        </div>
      )}

      {canManage && <AppointmentDetailDialog id={detail?.id ?? null} timezone={detail?.timezone ?? "America/Sao_Paulo"} onClose={() => setDetail(null)} onChanged={() => void refresh()} />}
      <TicketIssuedDialog ticket={issued?.ticket ?? null} donorName={issued?.donorName ?? null} onClose={() => setIssued(null)} autoPrint={autoPrintTicket} />
      {alertModal}
    </div>
  );
};
