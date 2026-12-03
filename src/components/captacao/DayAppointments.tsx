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
import { fieldCls, smallLabelCls } from "./fieldStyles";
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

const COUNTERS: { label: string; match: (s: AppointmentStatus) => boolean }[] = [
  { label: "Agendados", match: (s) => s === "AGENDADO" },
  { label: "Compareceram", match: (s) => s === "COMPARECEU" },
  { label: "Pendentes de confirmação", match: (s) => s === "PENDENTE_CONFIRMACAO" },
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
  const inputCls = autoFocusSearch ? fieldCls.replace("sm:min-h-[36px]", "sm:min-h-[44px]") : fieldCls;
  const touchCls = autoFocusSearch ? "min-h-[44px]" : "min-h-[44px] sm:min-h-9";

  const load = useCallback(async () => {
    if (view === "calendar") return; // o calendário carrega o próprio período
    setLoading(true);
    setError(null);
    const filters = { date: canManage ? date || undefined : undefined, unitId: unitId ? Number(unitId) : undefined, status: status || undefined, page, limit: PAGE_SIZE };
    try {
      setData(q ? await captacaoService.searchDayAppointments(q, filters) : await captacaoService.listDayAppointments(filters));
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
          <Button type="button" className="min-h-[44px] bg-primary hover:bg-primary/90 text-primary-foreground font-black rounded-xl"
            disabled={busyId !== null} onClick={() => void mark(a, "COMPARECEU")} aria-label={`Fazer check-in de ${a.donorName ?? "doador"}`}>
            <UserCheck aria-hidden="true" /> Fazer check-in
          </Button>
          <Button type="button" variant="outline" className="min-h-[44px] rounded-xl" disabled={busyId !== null}
            onClick={() => void mark(a, "FALTOU")} aria-label={`Registrar falta de ${a.donorName ?? "doador"}`}>
            <UserX aria-hidden="true" /> Faltou
          </Button>
        </>
      )}
      {canManage && <Button type="button" variant="outline" className="min-h-[44px] rounded-xl" onClick={() => setDetail({ id: a.id, timezone: a.agendaTimezone })}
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

  return (
    <div className="space-y-4">
      <div role="search" aria-label="Filtrar agendados do dia" className="flex flex-wrap items-end gap-3 bg-white/70 backdrop-blur-md p-3 rounded-2xl border border-slate-200/50 shadow-sm">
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
            <p className="min-h-[44px] sm:min-h-[36px] flex items-center text-sm font-black text-slate-800">Hoje</p>
          </div>
        ) : null}
        <div className="w-48">
          <label htmlFor="day-unit" className={smallLabelCls}>Unidade</label>
          <select id="day-unit" className={inputCls} value={unitId} onChange={(e) => resetPage(setUnitId)(e.target.value)}>
            <option value="">Todas</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="w-48">
          <label htmlFor="day-status" className={smallLabelCls}>Situação</label>
          <select id="day-status" className={inputCls} value={status} onChange={(e) => resetPage(setStatus)(e.target.value as AppointmentStatus | "")}>
            <option value="">Todas</option>
            {APPOINTMENT_STATUSES.map((s) => <option key={s} value={s}>{APPOINTMENT_STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <form onSubmit={submitSearch} className="flex items-end gap-2 flex-1 min-w-[240px]">
          <div className="flex-1">
            <label htmlFor="day-q" className={smallLabelCls}>Nome, CPF ou e-mail</label>
            <input id="day-q" ref={searchRef} type="search" className={inputCls} value={draftQ} maxLength={100} autoComplete="off" onChange={(e) => setDraftQ(e.target.value)} />
          </div>
          <Button type="submit" variant="outline" className={touchCls}><Search aria-hidden="true" /> Buscar</Button>
          {q && (
            <Button type="button" variant="ghost" className={touchCls} onClick={() => { setDraftQ(""); setQ(""); setPage(1); }}>Limpar busca</Button>
          )}
        </form>
        <Button type="button" variant="outline" className={touchCls} onClick={() => void refresh()} disabled={loading && view === "list"}>
          <RotateCw aria-hidden="true" /> Atualizar
        </Button>
        {canManage && <div role="group" aria-label="Forma de visualização" className="flex rounded-xl border border-slate-200 bg-white p-0.5">
          {([["list", "Lista", List], ["calendar", "Calendário", CalendarDays]] as const).map(([v, label, Icon]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => changeView(v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[44px] sm:min-h-9 text-sm font-bold transition-colors ${view === v ? "bg-primary text-primary-foreground" : "text-slate-700 hover:bg-slate-100"}`}>
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>}
      </div>

      {view === "calendar" ? (
        <CalendarView unitId={unitId} status={status} q={q} reloadToken={calendarTick} unitName={unitName} renderActions={renderActions} />
      ) : (
        <div className="flex-1 min-w-0 space-y-4">
      {data && data.items.length > 0 && (
        <dl aria-label="Resumo por situação" className="flex flex-wrap gap-2">
          {COUNTERS.map((c) => (
            <div key={c.label} className="rounded-xl border border-slate-200/60 bg-white/70 px-3 py-2">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{c.label}</dt>
              <dd className="text-xl font-black tabular-nums text-slate-800">{data.items.filter((a) => c.match(a.status)).length}</dd>
            </div>
          ))}
          {data.total > data.items.length && <p className="self-center text-xs text-slate-600">Contagem desta página ({data.items.length} de {data.total}).</p>}
        </dl>
      )}

      <AsyncBlock loading={loading} error={error} onRetry={load} skeletonClassName="h-48" empty={!!data && data.items.length === 0}
        emptyText={isToday && !unitId && !status && !q ? "Nenhum agendamento hoje." : "Nenhum agendamento para os filtros selecionados."}>
        <ul aria-label="Agendados do dia" className="space-y-2">
            {data?.items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-3 sm:p-4">
                <p className="w-16 text-lg font-black tabular-nums text-slate-800">{formatTime(a.slotStart, a.agendaTimezone)}</p>
                <div className="min-w-0 flex-1 basis-48 space-y-0.5">
                  <DonorCell item={a} />
                  <p className="text-xs text-slate-600 truncate">{a.agendaName} · {unitName(a.unitId)}</p>
                </div>
                <p className="font-mono text-xs text-slate-700"><span className="sr-only">CPF </span><CpfText item={a} /></p>
                <StatusPill status={a.status} />
                {arrivalWarning && isToday && a.status === "AGENDADO" && <ArrivalBadge slotStart={a.slotStart} />}
                <div className="flex flex-wrap items-center gap-2 ml-auto">{renderActions(a)}</div>
              </li>
            ))}
          </ul>
        <nav aria-label="Paginação dos agendados do dia" className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <p className="text-xs text-slate-600">{data?.total ?? 0} agendamento(s) · página {page} de {pages}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className={autoFocusSearch ? "min-h-[44px]" : undefined} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
            <Button type="button" variant="outline" size="sm" className={autoFocusSearch ? "min-h-[44px]" : undefined} disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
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
