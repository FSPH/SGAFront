import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle, ChevronLeft, ChevronRight, Clock, Eye, EyeOff, Network, RotateCw, Send, ShieldOff, UserCheck, UserX, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { ChartCard } from "@/components/analytics/ChartCard";
import { useAlert } from "@/hooks/useAlert";
import { formatDateISO, formatDateTime } from "@/lib/format";
import { captacaoService, type AttendanceTicket } from "@/services/captacaoService";
import {
  APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUSES, EMAIL_KIND_LABEL,
  type AppointmentDetail, type AppointmentListItem, type AppointmentPage, type AppointmentStatus, type AttendanceStatus, type EmailStatus,
} from "@/shared/captacao";
import {
  appointmentActions, attendanceErrorMessage, canResendEmail, emailErrorText, emailStatusLabel, errorMessage, formatAnswer, formatCpf, maskCpf,
} from "./captacaoLogic";
import { fieldCls, smallLabelCls } from "./fieldStyles";
import { TicketIssuedDialog } from "./TicketIssuedDialog";

interface AppointmentsPanelProps {
  agendaId: number;
  timezone: string;
}

const PAGE_SIZE = 20;

/** Cores com texto -800 sobre fundo -50 (AA em 11px bold); EXPIRADO usa borda tracejada para não depender só da cor. */
export const STATUS_STYLE: Record<AppointmentStatus, string> = {
  PENDENTE_CONFIRMACAO: "bg-amber-100 text-amber-800 border-amber-200",
  AGENDADO: "bg-accent text-secondary-foreground border-primary/20",
  CANCELADO: "bg-slate-100 text-slate-700 border-slate-200",
  COMPARECEU: "bg-green-100 text-green-800 border-green-200",
  FALTOU: "bg-red-100 text-red-800 border-red-200",
  EXPIRADO: "bg-white text-slate-700 border-slate-400 border-dashed",
};

const EMAIL_STYLE: Record<EmailStatus, string> = {
  PENDING: "bg-blue-50 text-blue-800 border-blue-200",
  SENDING: "bg-blue-50 text-blue-800 border-blue-200",
  SENT: "bg-emerald-50 text-emerald-800 border-emerald-200",
  FAILED: "bg-red-50 text-red-800 border-red-200",
  SKIPPED: "bg-slate-100 text-slate-700 border-slate-200",
};

const pill = "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11.5px] font-extrabold";

export const StatusPill: React.FC<{ status: AppointmentStatus }> = ({ status }) => (
  <span className={`${pill} ${STATUS_STYLE[status]}`}>{APPOINTMENT_STATUS_LABEL[status]}</span>
);

/** Situação + prazo do double opt-in (pendente), para a célula das tabelas. */
export const StatusCell: React.FC<{ item: Pick<AppointmentListItem, "status" | "confirmExpiresAt">; timezone: string }> = ({ item, timezone }) => (
  <div className="space-y-0.5">
    <StatusPill status={item.status} />
    {item.status === "PENDENTE_CONFIRMACAO" && item.confirmExpiresAt && (
      <p className="text-[11px] text-slate-600 tabular-nums">confirma até {formatDateTime(item.confirmExpiresAt, timezone)}</p>
    )}
  </div>
);

/** Doador (nome + e-mail) de uma linha de agendamento; anonimizado não mostra dado pessoal. Compartilhado com "Agendados do dia". */
export const DonorCell: React.FC<{ item: Pick<AppointmentListItem, "anonymized" | "donorName"> & { donorEmail?: string | null } }> = ({ item }) =>
  item.anonymized ? <span className="italic text-slate-600">Anonimizado</span> : (
    <div className="min-w-0">
      <p className="font-bold text-slate-800 truncate max-w-[220px]">{item.donorName ?? "—"}</p>
      {item.donorEmail !== undefined && <p className="text-xs text-slate-600 truncate max-w-[220px]">{item.donorEmail ?? ""}</p>}
    </div>
  );

/** CPF sempre mascarado na lista (o completo só no detalhe, com registro de acesso). */
export const CpfText: React.FC<{ item: Pick<AppointmentListItem, "anonymized" | "donorCpf"> }> = ({ item }) => (
  <>{item.anonymized ? "—" : maskCpf(item.donorCpf)}</>
);

/** Agendamentos da agenda: lista paginada, filtros e detalhe com ações (presença, cancelar, anonimizar, e-mails). */
export const AppointmentsPanel: React.FC<AppointmentsPanelProps> = ({ agendaId, timezone }) => {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<AppointmentStatus | "">("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AppointmentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  const rangeInvalid = from !== "" && to !== "" && to < from;

  const load = useCallback(async () => {
    if (rangeInvalid) return;
    setLoading(true);
    setError(null);
    try {
      setData(await captacaoService.listAppointments(agendaId, { from: from || undefined, to: to || undefined, status: status || undefined, page, limit: PAGE_SIZE }));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar os agendamentos."));
    } finally {
      setLoading(false);
    }
  }, [agendaId, from, to, status, page, rangeInvalid]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <ChartCard title="Agendamentos" description="CPF mascarado na lista. Abra o detalhe para ver respostas e e-mails (o acesso é registrado).">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <label htmlFor="ap-from" className={smallLabelCls}>De</label>
          <input id="ap-from" type="date" className={fieldCls} value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} />
        </div>
        <div className="w-40">
          <label htmlFor="ap-to" className={smallLabelCls}>Até</label>
          <input id="ap-to" type="date" className={fieldCls} value={to} aria-invalid={rangeInvalid}
            aria-describedby={rangeInvalid ? "ap-range-err" : undefined} onChange={(e) => resetPage(setTo)(e.target.value)} />
        </div>
        <div className="w-52">
          <label htmlFor="ap-status" className={smallLabelCls}>Situação</label>
          <select id="ap-status" className={fieldCls} value={status} onChange={(e) => resetPage(setStatus)(e.target.value as AppointmentStatus | "")}>
            <option value="">Todas</option>
            {APPOINTMENT_STATUSES.map((s) => <option key={s} value={s}>{APPOINTMENT_STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={() => void load()} disabled={loading || rangeInvalid}>
          <RotateCw aria-hidden="true" /> Atualizar
        </Button>
        {rangeInvalid && <p id="ap-range-err" className="text-xs font-bold text-red-700">O fim deve ser depois do início.</p>}
      </div>

      <AsyncBlock loading={loading} error={error} onRetry={load} skeletonClassName="h-48" empty={!!data && data.items.length === 0}
        emptyText="Nenhum agendamento para os filtros selecionados.">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Horário</TableHead>
              <TableHead>Usuário</TableHead>
              <TableHead>CPF</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead><span className="sr-only">Ações</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="tabular-nums">{formatDateTime(a.slotStart, timezone)}</TableCell>
                <TableCell><DonorCell item={a} /></TableCell>
                <TableCell className="font-mono text-xs"><CpfText item={a} /></TableCell>
                <TableCell><StatusCell item={a} timezone={timezone} /></TableCell>
                <TableCell className="text-right">
                  <Button type="button" variant="outline" size="sm" onClick={() => setDetailId(a.id)}
                    aria-label={`Detalhes do agendamento de ${formatDateTime(a.slotStart, timezone)}`}>
                    Detalhes
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <nav aria-label="Paginação dos agendamentos" className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <p className="text-xs text-slate-600">{data?.total ?? 0} agendamento(s) · página {page} de {pages}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      </AsyncBlock>

      <AppointmentDetailDialog id={detailId} timezone={timezone} onClose={() => setDetailId(null)} onChanged={() => void load()} />
    </ChartCard>
  );
};

// ─── Detalhe ────────────────────────────────────────────────────────────────

interface DetailProps {
  id: number | null;
  timezone: string;
  onClose: () => void;
  onChanged: () => void;
}

const DataRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[140px_1fr] gap-2 py-1">
    <dt className="text-xs font-black uppercase tracking-wider text-slate-600">{label}</dt>
    <dd className="text-sm text-slate-800 break-words">{children}</dd>
  </div>
);

const noteCls = "flex items-start gap-2 rounded-xl border p-3 text-sm";

/** Explica o estado do double opt-in (o que o operador pode e não pode fazer). */
const StatusNote: React.FC<{ detail: AppointmentDetail; timezone: string }> = ({ detail, timezone }) => {
  if (detail.status === "PENDENTE_CONFIRMACAO") {
    return (
      <p role="note" className={`${noteCls} border-violet-200 bg-violet-50 text-violet-900`}>
        <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          O usuário ainda não confirmou pelo link do e-mail. A vaga fica reservada
          {detail.confirmExpiresAt ? ` até ${formatDateTime(detail.confirmExpiresAt, timezone)}` : " até o prazo de confirmação"}; depois disso
          o pedido expira, a vaga é liberada e os dados são apagados. Presença só pode ser registrada após a confirmação.
        </span>
      </p>
    );
  }
  if (detail.status === "EXPIRADO") {
    return (
      <p role="note" className={`${noteCls} border-slate-300 bg-slate-50 text-slate-800`}>
        <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span>O prazo de confirmação venceu sem o usuário confirmar. A vaga foi liberada e os dados pessoais são apagados automaticamente.</span>
      </p>
    );
  }
  return null;
};

/** Comprovante do aceite: data + sha256 do texto aceito (o hash fica recolhido, é só para auditoria). */
const ConsentValue: React.FC<{ at: string | null; extra?: string; timezone: string; notApplicable: string }> = ({ at, extra, timezone, notApplicable }) =>
  at ? <>{extra ? `${extra} · ` : ""}aceito em {formatDateTime(at, timezone)}</> : <span className="text-slate-600">{notApplicable}</span>;

export const AppointmentDetailDialog: React.FC<DetailProps> = ({ id, timezone, onClose, onChanged }) => {
  const [detail, setDetail] = useState<AppointmentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCpf, setShowCpf] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ ticket: AttendanceTicket; donorName: string | null } | null>(null);
  const { showAlert, confirm, alertModal } = useAlert();
  /** Cada carga ganha um número; resposta de carga antiga (outro id ou diálogo fechado) é descartada. */
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqId.current;
    if (id == null) return;
    setLoading(true);
    setError(null);
    try {
      const d = await captacaoService.getAppointment(id);
      if (req === reqId.current) setDetail(d);
    } catch (e) {
      if (req === reqId.current) setError(errorMessage(e, "Não foi possível carregar o agendamento."));
    } finally {
      if (req === reqId.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpa o detalhe anterior ao trocar de agendamento/fechar
    setDetail(null);
    setError(null);
    setLoading(false);
    setShowCpf(false);
    void load();
  }, [load]);

  const run = async <T,>(key: string, fn: () => Promise<T>, success: string | ((result: T) => string | null)) => {
    setBusy(key);
    try {
      const result = await fn();
      const description = typeof success === "function" ? success(result) : success;
      if (description !== null) showAlert({ title: "Pronto", description, type: "success" });
      onChanged();
      await load();
    } catch (e) {
      showAlert({ title: "Não foi possível concluir", description: attendanceErrorMessage(e), type: "error" });
    } finally {
      setBusy(null);
    }
  };

  const attendance = (s: AttendanceStatus) => {
    if (!detail) return;
    return run(s, async () => {
      const result = await captacaoService.setAttendance(detail.id, s);
      // Com senha emitida, o modal da senha substitui o alerta simples de sucesso.
      if (s === "COMPARECEU" && result.ticket) setIssued({ ticket: result.ticket, donorName: detail.donorName });
      return result;
    }, (r) => (r.ticket ? null : `Presença registrada: ${APPOINTMENT_STATUS_LABEL[s]}.`));
  };

  const cancel = () => {
    if (!detail) return;
    const pending = detail.status === "PENDENTE_CONFIRMACAO";
    confirm(
      pending ? "Cancelar pedido não confirmado?" : "Cancelar agendamento?",
      pending
        ? "O pedido ainda não foi confirmado pelo usuário. A vaga será liberada e nenhum e-mail será enviado."
        : "A vaga será liberada e o usuário receberá um e-mail de cancelamento.",
      () => void run("cancel", () => captacaoService.cancelAppointment(detail.id), pending ? "Pedido cancelado." : "Agendamento cancelado."),
      "Sim, cancelar",
      "Voltar",
    );
  };

  const cancelSameIp = () => {
    if (!detail) return;
    const n = detail.sameIpActive;
    const includesThis = appointmentActions(detail).canCancel && Date.parse(detail.slotStart) > Date.now();
    confirm(
      "Cancelar todos da mesma rede?",
      `Serão cancelados os agendamentos ativos e futuros desta agenda feitos a partir da mesma rede: ${n} outro(s)${includesThis ? " e este" : ""}. ` +
        "Quem já tinha confirmado recebe e-mail de cancelamento; pedidos ainda não confirmados são apenas liberados. " +
        "Redes compartilhadas (empresa, universidade, Wi-Fi público) podem ter usuários legítimos: revise antes de continuar.",
      () => void run("same-ip", () => captacaoService.cancelSameIp(detail.id), (r) =>
        r.cancelled > 0 ? `${r.cancelled} agendamento(s) cancelado(s).` : "Nenhum agendamento ativo para cancelar (eles podem já ter sido cancelados)."),
      "Sim, cancelar todos",
      "Voltar",
    );
  };

  const anonymize = () =>
    detail && confirm("Anonimizar dados?", "Nome, contato, CPF, data de nascimento e respostas serão apagados definitivamente. O registro fica só para estatística. Esta ação não pode ser desfeita.",
      () => void run("anonymize", () => captacaoService.anonymizeAppointment(detail.id), "Dados pessoais anonimizados."), "Sim, anonimizar");

  const resend = (emailId: number) => run(`email-${emailId}`, () => captacaoService.resendEmail(emailId), "E-mail recolocado na fila de envio.");

  const actions = detail ? appointmentActions(detail) : null;
  const hashes = detail
    ? ([["Aviso de privacidade", detail.consentNoticeSha256], ["Dados de saúde", detail.healthConsentSha256], ["Autorização do responsável", detail.guardianConsentSha256]] as const)
        .filter(([, h]) => !!h)
    : [];

  return (
    <>
    <Dialog open={id != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-4 custom-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-black text-slate-800">Agendamento</DialogTitle>
          <DialogDescription>
            {detail ? `${formatDateTime(detail.slotStart, timezone)} · criado em ${formatDateTime(detail.createdAt, timezone)}` : "Carregando dados do agendamento."}
          </DialogDescription>
        </DialogHeader>
        <AsyncBlock loading={loading && !detail} error={error} onRetry={load} skeletonClassName="h-48">
          {detail && actions && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={detail.status} />
                {detail.anonymized && <span className={`${pill} bg-slate-100 text-slate-700 border-slate-200`}>Anonimizado</span>}
              </div>
              <StatusNote detail={detail} timezone={timezone} />

              {detail.sameIpActive > 0 && (
                <div role="note" className={`${noteCls} flex-col sm:flex-row sm:items-center justify-between border-amber-300 bg-amber-50 text-amber-900`}>
                  <p className="flex items-start gap-2">
                    <Network className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>{detail.sameIpActive}</strong> outro(s) agendamento(s) ativo(s) e futuro(s) desta agenda vieram da mesma rede.
                      Pode ser abuso (reserva em massa) ou uma rede compartilhada.
                    </span>
                  </p>
                  <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9 shrink-0 border-amber-400 bg-white text-amber-900 hover:bg-amber-100"
                    disabled={busy !== null} onClick={cancelSameIp}>
                    <XCircle aria-hidden="true" /> {busy === "same-ip" ? "Cancelando…" : "Cancelar todos da mesma rede"}
                  </Button>
                </div>
              )}

              <section aria-labelledby="ap-donor-h">
                <h3 id="ap-donor-h" className="text-sm font-black text-slate-800 mb-1">Usuário</h3>
                {detail.anonymized ? (
                  <p className="text-sm text-slate-600">Os dados pessoais deste agendamento foram anonimizados.</p>
                ) : (
                  <dl>
                    <DataRow label="Nome">{detail.donorName ?? "—"}</DataRow>
                    <DataRow label="E-mail">{detail.donorEmail ?? "—"}</DataRow>
                    {detail.donorPhone && <DataRow label="Telefone">{detail.donorPhone}</DataRow>}
                    {detail.donorCpf && (
                      <DataRow label="CPF">
                        <span className="font-mono">{showCpf ? formatCpf(detail.donorCpf) : maskCpf(detail.donorCpf)}</span>
                        <Button type="button" variant="ghost" size="sm" className="ml-2" aria-pressed={showCpf} onClick={() => setShowCpf((v) => !v)}>
                          {showCpf ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />} {showCpf ? "Ocultar" : "Mostrar"}
                        </Button>
                      </DataRow>
                    )}
                    {detail.donorBirthDate && <DataRow label="Nascimento">{formatDateISO(detail.donorBirthDate)}</DataRow>}
                    {detail.confirmedAt && <DataRow label="Confirmado em">{formatDateTime(detail.confirmedAt, timezone)}</DataRow>}
                    {detail.cancelledAt && <DataRow label="Cancelado em">{formatDateTime(detail.cancelledAt, timezone)}</DataRow>}
                  </dl>
                )}
              </section>

              {!detail.anonymized && (
                <section aria-labelledby="ap-consent-h">
                  <h3 id="ap-consent-h" className="text-sm font-black text-slate-800 mb-1">Consentimentos</h3>
                  <dl>
                    <DataRow label="Privacidade">
                      <ConsentValue at={detail.consentAt} extra={detail.consentVersion ? `versão ${detail.consentVersion}` : undefined} timezone={timezone} notApplicable="—" />
                    </DataRow>
                    <DataRow label="Dados de saúde">
                      <ConsentValue at={detail.healthConsentAt} timezone={timezone} notApplicable="Não se aplica (sem questionário)" />
                    </DataRow>
                    <DataRow label="Responsável">
                      <ConsentValue at={detail.guardianConsentAt} timezone={timezone} notApplicable="Não se aplica (usuário maior de idade)" />
                    </DataRow>
                  </dl>
                  {hashes.length > 0 && (
                    <details className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
                      <summary className="cursor-pointer font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 rounded">
                        Comprovantes (sha256 do texto aceito)
                      </summary>
                      <dl className="mt-1 space-y-1">
                        {hashes.map(([label, h]) => (
                          <div key={label}>
                            <dt className="font-bold">{label}</dt>
                            <dd><code className="font-mono break-all">{h}</code></dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </section>
              )}

              <section aria-labelledby="ap-answers-h">
                <h3 id="ap-answers-h" className="text-sm font-black text-slate-800 mb-1">
                  Respostas{detail.questionarioVersion != null ? ` (questionário v${detail.questionarioVersion})` : ""}
                </h3>
                {detail.respostas.length === 0 ? (
                  <p className="text-sm text-slate-600">Sem respostas registradas.</p>
                ) : (
                  <dl className="divide-y divide-slate-100">
                    {detail.respostas.map((r) => <DataRow key={r.key} label={r.text}>{formatAnswer(r.value)}</DataRow>)}
                  </dl>
                )}
              </section>

              <section aria-labelledby="ap-emails-h">
                <h3 id="ap-emails-h" className="text-sm font-black text-slate-800 mb-1">E-mails</h3>
                {detail.emails.length === 0 ? (
                  <p className="text-sm text-slate-600">Nenhum e-mail gerado.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.emails.map((m) => {
                      const errText = m.status === "FAILED" || m.status === "SKIPPED" ? emailErrorText(m.lastError) : null;
                      const resendable = canResendEmail(m);
                      return (
                        <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-bold text-slate-800">
                              {EMAIL_KIND_LABEL[m.kind] ?? "Outro e-mail"} <span className={`${pill} ml-1 ${EMAIL_STYLE[m.status]}`}>{emailStatusLabel(m)}</span>
                            </p>
                            <p className="text-xs text-slate-600">
                              {m.sentAt ? `Enviado em ${formatDateTime(m.sentAt, timezone)}` : `${m.attempts} tentativa(s)`}
                              {m.status === "PENDING" && m.nextAttemptAt ? ` · próxima em ${formatDateTime(m.nextAttemptAt, timezone)}` : ""}
                            </p>
                            {errText && <p className="text-xs text-slate-700 break-words">{errText}</p>}
                            {m.status === "FAILED" && !resendable && (
                              <p className="text-xs text-slate-600">Não pode ser reenviado: o conteúdo do e-mail já foi apagado.</p>
                            )}
                          </div>
                          {resendable && (
                            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void resend(m.id)}>
                              <Send aria-hidden="true" /> {busy === `email-${m.id}` ? "Reenviando…" : "Reenviar"}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-2">
                  {actions.canAttend && (
                    <>
                      <Button type="button" variant="outline" disabled={busy !== null || detail.status === "COMPARECEU"} onClick={() => void attendance("COMPARECEU")}>
                        <UserCheck aria-hidden="true" /> Compareceu
                      </Button>
                      <Button type="button" variant="outline" disabled={busy !== null || detail.status === "FALTOU"} onClick={() => void attendance("FALTOU")}>
                        <UserX aria-hidden="true" /> Faltou
                      </Button>
                    </>
                  )}
                  {actions.canCancel && (
                    <Button type="button" variant="destructive" disabled={busy !== null} onClick={cancel}>
                      <XCircle aria-hidden="true" /> {detail.status === "PENDENTE_CONFIRMACAO" ? "Cancelar pedido" : "Cancelar agendamento"}
                    </Button>
                  )}
                  {actions.canAnonymize && (
                    <Button type="button" variant="ghost" className="text-red-700" disabled={busy !== null || !!actions.anonymizeBlockedReason}
                      aria-describedby={actions.anonymizeBlockedReason ? "ap-anon-hint" : undefined} onClick={anonymize}>
                      <ShieldOff aria-hidden="true" /> Anonimizar
                    </Button>
                  )}
                </div>
                {actions.anonymizeBlockedReason && (
                  <p id="ap-anon-hint" className="flex items-start gap-1.5 text-xs text-slate-600">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" /> {actions.anonymizeBlockedReason}
                  </p>
                )}
              </div>
            </div>
          )}
        </AsyncBlock>
        {alertModal}
      </DialogContent>
    </Dialog>
    <TicketIssuedDialog ticket={issued?.ticket ?? null} donorName={issued?.donorName ?? null} onClose={() => setIssued(null)} />
    </>
  );
};
