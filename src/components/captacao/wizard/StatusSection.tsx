import React from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Info, RotateCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AGENDA_STATUS_LABEL, type AgendaStatus } from "@/shared/captacao";
import { ADMIN_CONSENT_HREF, fieldId } from "../captacaoLogic";
import { errorCls, hintCls } from "../fieldStyles";

/** Estado do consentimento global visto pelo formulário (ver useGlobalConsent). */
export interface ConsentCheck {
  /** Pendências do global para ativar esta agenda (vazio = suficiente ou ainda não verificado). */
  issues: string[];
  /** Verificação em andamento (admin): "Ativar" fica bloqueado até terminar. */
  loading: boolean;
  /** Quem não é administrador não lê o global: o back confere ao ativar e recusa com mensagem clara. */
  unverifiable: boolean;
  onRecheck: () => void;
}

interface StatusSectionProps {
  status: AgendaStatus;
  /** Situações oferecidas (rascunho/ativa; inativa só para agenda que já saiu do rascunho). */
  statuses: readonly AgendaStatus[];
  /** Impedimentos para ATIVA (mensagens de validação); vazio = pode ativar. */
  activationIssues: string[];
  consent: ConsentCheck;
  statusError?: string;
  /** Janelas de atendimento cadastradas (sem nenhuma, a agenda ativa fica fora do ar). */
  windowCount: number;
  footerHint: string;
  onStatus: (status: AgendaStatus) => void;
}

const STATUS_HINT: Record<AgendaStatus, string> = {
  DRAFT: "Fica salva e visível só aqui; o site não oferece horários.",
  ACTIVE: "O site passa a oferecer os horários aos doadores.",
  INACTIVE: "Sai do site; agendamentos existentes são mantidos.",
};

/** Situação da agenda + avisos de consentimento global (LGPD) e impedimentos de ativação. Usado na revisão do wizard e na aba Dados. */
export const StatusSection: React.FC<StatusSectionProps> = ({ status, statuses, activationIssues, consent, statusError, windowCount, footerHint, onStatus }) => {
  const consentBlocked = consent.issues.length > 0 || consent.loading;
  const canActivate = activationIssues.length === 0 && !consentBlocked;
  return (
    <>
      {consent.issues.length > 0 && (
        <section aria-labelledby="rv-consent-h" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <h3 id="rv-consent-h" className="flex items-center gap-2 text-base font-black">
            <ShieldAlert className="w-4 h-4" aria-hidden="true" /> Consentimento (LGPD) incompleto
          </h3>
          <p className="mt-1">O consentimento é global, não por agenda. Enquanto faltar texto, a agenda só pode ficar como rascunho:</p>
          <ul className="list-disc pl-5 mt-1">{consent.issues.map((m) => <li key={m}>{m}</li>)}</ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={ADMIN_CONSENT_HREF} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-9 rounded-lg border border-amber-400 bg-white px-3 text-sm font-bold text-amber-900 hover:bg-amber-100">
              <ExternalLink className="w-4 h-4" aria-hidden="true" /> Abrir Admin &gt; Configurações (nova aba)
            </a>
            <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9 bg-white" onClick={consent.onRecheck}>
              <RotateCw aria-hidden="true" /> Verificar novamente
            </Button>
          </div>
        </section>
      )}
      {consent.unverifiable && (
        <p role="note" className="flex items-start gap-2 text-sm text-slate-700">
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          O consentimento (LGPD) é global e só um administrador consegue consultá-lo. Se a ativação for recusada por falta de texto,
          peça a um administrador para preenchê-lo em Admin &gt; Configurações.
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="text-base font-black text-slate-800 mb-1">Situação da agenda</legend>
        <RadioGroup value={status} onValueChange={(v) => onStatus(v as AgendaStatus)} className="grid gap-2"
          aria-invalid={!!statusError || undefined} aria-describedby={statusError ? `${fieldId("status")}-err` : undefined}>
          {statuses.map((s) => (
            <div key={s} className="flex items-start gap-3 min-h-[44px] rounded-xl border border-slate-200 bg-white/70 p-3">
              <RadioGroupItem value={s} id={`${fieldId("status")}-${s}`} className="mt-0.5" />
              <Label htmlFor={`${fieldId("status")}-${s}`} className="flex flex-col gap-0.5 text-sm font-bold text-slate-800">
                {s === "ACTIVE" ? "Publicar (ativa)" : s === "DRAFT" ? "Manter como rascunho" : AGENDA_STATUS_LABEL[s]}
                <span className="font-medium text-slate-600">{STATUS_HINT[s]}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        {statusError && <p id={`${fieldId("status")}-err`} className={errorCls}>{statusError}</p>}
        {status === "ACTIVE" && !canActivate && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Para publicar, ajuste antes:</p>
              <ul className="list-disc pl-5">
                {[...activationIssues, ...consent.issues].map((m) => <li key={m}>{m}</li>)}
                {consent.loading && <li>Verificando o consentimento global…</li>}
              </ul>
            </div>
          </div>
        )}
        {status === "ACTIVE" && canActivate && (
          <p className="flex items-start gap-2 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            {windowCount > 0 ? "Tudo pronto para publicar." : "Pronta, mas sem horários cadastrados: ficará fora do ar no site até haver uma janela."}
          </p>
        )}
        <p className={hintCls}>{footerHint}</p>
      </fieldset>
    </>
  );
};
