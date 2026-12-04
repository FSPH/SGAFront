import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, CalendarCheck, CheckCircle2, Loader2, Trash2, XCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlert } from "@/hooks/useAlert";
import { ApiError } from "@/lib/apiClient";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import { MANAGE_TOKEN_RE, PUBLIC_STATUS_LABEL, type PublicAppointment } from "@/shared/captacao";
import { DonorRecovery } from "./DonorRecovery";
import { usePublicPage } from "./PublicPageContext";
import { describeReadError, donorRecoveryAvailable, formatSlotLong } from "./agendarLogic";
import { cardCls, dangerBtn, primaryBtn, secondaryBtn } from "./styles";

const ACTION_ERRORS: Record<string, string> = {
  CONFIRMATION_EXPIRED: "O prazo para confirmar terminou e o horário foi liberado. Faça um novo agendamento.",
  NOT_CONFIRMABLE: "Este agendamento não pode mais ser confirmado.",
  NOT_CANCELLABLE: "Este agendamento não pode mais ser cancelado (o horário já passou ou ele já foi encerrado).",
};

function describeActionError(e: unknown): string {
  if (e instanceof ApiError && e.code && ACTION_ERRORS[e.code]) return ACTION_ERRORS[e.code];
  return describeReadError(e, "Não foi possível concluir a ação. Tente novamente.");
}

const STATUS_STYLE: Partial<Record<PublicAppointment["status"], string>> = {
  AGENDADO: "bg-emerald-50 text-emerald-900 border-emerald-200",
  PENDENTE_CONFIRMACAO: "bg-amber-50 text-amber-900 border-amber-300",
  CANCELADO: "bg-slate-100 text-slate-800 border-slate-300",
  EXPIRADO: "bg-slate-100 text-slate-800 border-slate-300",
  COMPARECEU: "bg-sky-50 text-sky-900 border-sky-200",
  FALTOU: "bg-red-50 text-red-900 border-red-200",
};

/**
 * Consulta do agendamento pelo código (token no caminho do hash; nunca em query, storage ou log).
 * Permite confirmar (quando pendente), cancelar e excluir os próprios dados (LGPD).
 */
export const ConsultaAgendamento: React.FC<{ token: string }> = ({ token }) => {
  const { page } = usePublicPage();
  const { confirm, alertModal } = useAlert();
  const valid = MANAGE_TOKEN_RE.test(token);
  const [appointment, setAppointment] = useState<PublicAppointment | null>(null);
  const [loading, setLoading] = useState(valid);
  const [error, setError] = useState<string | null>(valid ? null : "O código informado não é válido.");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"confirm" | "cancel" | "erase" | null>(null);
  const [erased, setErased] = useState(false);
  const [profileOffered, setProfileOffered] = useState(false);

  const load = useCallback(async () => {
    if (!MANAGE_TOKEN_RE.test(token)) return;
    setLoading(true);
    setError(null);
    try {
      setAppointment(await captacaoPublicService.getAppointment(token));
    } catch (e) {
      setAppointment(null);
      setError(describeReadError(e, "Não foi possível consultar o agendamento."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  // Opção de apagar o cadastro de doador: só se a agenda do agendamento tem o cadastro ligado (melhor esforço).
  const agendaSlug = appointment?.agenda.slug;
  useEffect(() => {
    if (!agendaSlug) return;
    let cancelled = false;
    (async () => {
      try {
        const a = await captacaoPublicService.getAgenda(agendaSlug);
        if (!cancelled) setProfileOffered(donorRecoveryAvailable(a));
      } catch { if (!cancelled) setProfileOffered(false); }
    })();
    return () => { cancelled = true; };
  }, [agendaSlug]);

  const run = async (kind: "confirm" | "cancel" | "erase", fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    setActionError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setActionError(describeActionError(e));
    } finally {
      setBusy(null);
    }
  };

  const doConfirm = () => run("confirm", async () => {
    const res = await captacaoPublicService.confirm(token);
    setAppointment(res.appointment);
    setNotice(res.alreadyConfirmed ? "Este agendamento já estava confirmado." : "Agendamento confirmado! Enviaremos as instruções por e-mail.");
  });

  const doCancel = () => run("cancel", async () => {
    setAppointment(await captacaoPublicService.cancel(token));
    setNotice("Agendamento cancelado. O horário foi liberado.");
  });

  const doErase = () => run("erase", async () => {
    await captacaoPublicService.erase(token);
    setAppointment(null);
    setErased(true);
  });

  if (erased) {
    return (
      <section className={`${cardCls} p-8 text-center space-y-3`} role="status">
        <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-700" aria-hidden="true" />
        <h2 className="text-xl font-black text-slate-800">Seus dados foram excluídos</h2>
        <p className="text-sm text-slate-700">Se o horário ainda era futuro, ele foi cancelado. Este código não vale mais.</p>
        <Link to="/agendar" className={primaryBtn}>Ver agendas disponíveis</Link>
      </section>
    );
  }

  if (loading) {
    return (
      <div aria-busy="true" className="space-y-3">
        <span className="sr-only" role="status">Consultando agendamento…</span>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !appointment) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 space-y-3">
        <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{error ?? "Agendamento não encontrado."}</p>
        <div className="flex flex-wrap gap-2">
          {valid && <button type="button" className={secondaryBtn} onClick={() => void load()}>Tentar novamente</button>}
          <Link to="/agendar" className={secondaryBtn}>Ver agendas disponíveis</Link>
        </div>
      </div>
    );
  }

  const a = appointment;
  return (
    <div className="space-y-5">
      <section aria-labelledby="consulta-title" className={`${cardCls} p-5 sm:p-6 space-y-4`}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="consulta-title" className="text-lg font-black text-slate-800 break-words">{a.agenda.name}</h2>
          <span className={`text-xs font-black px-2.5 py-1 rounded-full border whitespace-nowrap ${STATUS_STYLE[a.status] ?? "bg-slate-100 text-slate-800 border-slate-300"}`}>
            {PUBLIC_STATUS_LABEL[a.status]}
          </span>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs font-black uppercase tracking-wider text-slate-600">Horário</dt>
            <dd className="font-bold text-slate-800 first-letter:uppercase">{formatSlotLong(a.slotStart, a.agenda.timezone)}</dd>
          </div>
          {a.status === "PENDENTE_CONFIRMACAO" && a.confirmExpiresAt && (
            <div>
              <dt className="text-xs font-black uppercase tracking-wider text-slate-600">Confirme até</dt>
              <dd className="font-bold text-slate-800">{formatSlotLong(a.confirmExpiresAt, a.agenda.timezone)}</dd>
            </div>
          )}
        </dl>
        {a.agenda.instructions && <p className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-sm text-sky-900 whitespace-pre-line">{a.agenda.instructions}</p>}

        {notice && <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900"><CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{notice}</p>}
        {actionError && <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-800"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{actionError}</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          {a.confirmable && (
            <button type="button" className={primaryBtn} disabled={busy !== null} onClick={() => void doConfirm()}>
              {busy === "confirm" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CalendarCheck className="w-4 h-4" aria-hidden="true" />}
              Confirmar agendamento
            </button>
          )}
          {a.cancelable && !page.rules.cancel && (
            <p role="note" className="text-sm text-slate-700">O cancelamento pelo código está desligado. Para cancelar, procure a unidade de atendimento.</p>
          )}
          {a.cancelable && page.rules.cancel && (
            <button
              type="button"
              className={dangerBtn}
              disabled={busy !== null}
              onClick={() => confirm(
                "Cancelar agendamento?",
                "O horário será liberado para outras pessoas. Depois você poderá agendar novamente, se quiser.",
                () => void doCancel(),
                "Sim, cancelar",
                "Manter agendamento",
              )}
            >
              {busy === "cancel" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <XCircle className="w-4 h-4" aria-hidden="true" />}
              Cancelar agendamento
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="privacidade-title" className={`${cardCls} p-5 sm:p-6 space-y-3`}>
        <h2 id="privacidade-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Seus dados (LGPD)</h2>
        <p className="text-sm text-slate-700">
          Você pode pedir a exclusão dos seus dados deste agendamento. Se o horário ainda não aconteceu, ele será cancelado,
          e este código deixará de funcionar. Esta ação não pode ser desfeita.
        </p>
        <button
          type="button"
          className={dangerBtn}
          disabled={busy !== null}
          onClick={() => confirm(
            "Excluir meus dados?",
            "Seus dados serão apagados e o horário, se futuro, será cancelado. Esta ação é definitiva e o código deixará de funcionar.",
            () => void doErase(),
            "Sim, excluir meus dados",
            "Voltar",
          )}
        >
          {busy === "erase" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Trash2 className="w-4 h-4" aria-hidden="true" />}
          Excluir meus dados
        </button>
      </section>
      {profileOffered && (
        <DonorRecovery
          purposes={["ERASE"]}
          title="Seu cadastro de doador"
          description="Se você escolheu guardar seus dados para agilizar agendamentos, pode apagar esse cadastro a qualquer momento. Pedimos o CPF e o e-mail do cadastro e enviamos um código para confirmar."
        />
      )}
      {alertModal}
    </div>
  );
};
