import React from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Info, RotateCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Service, Unit } from "@/services/adminService";
import { AGENDA_STATUS_LABEL, CONFIGURABLE_DONOR_FIELDS, CONFIRMATION_MODE_LABEL, DONOR_EMAIL_MODE_LABEL, DONOR_FIELD_LABEL, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaPreview } from "../AgendaPreview";
import { ADMIN_CONSENT_HREF, agePolicyOf, ageSummary, effectiveChoice, effectivePolicy, fieldId, groupRegras, type FormState } from "../captacaoLogic";
import { errorCls, hintCls } from "../fieldStyles";

/** Estado do consentimento global visto pelo wizard (ver useGlobalConsent). */
export interface ConsentCheck {
  /** Pendências do global para ativar esta agenda (vazio = suficiente ou ainda não verificado). */
  issues: string[];
  /** Verificação em andamento (admin): "Ativar" fica bloqueado até terminar. */
  loading: boolean;
  /** Quem não é administrador não lê o global: o back confere ao ativar e recusa com mensagem clara. */
  unverifiable: boolean;
  onRecheck: () => void;
}

interface ReviewStepProps {
  form: FormState;
  agenda: Agenda;
  units: Unit[];
  services: Service[];
  /** Situações oferecidas (rascunho/ativa; inativa só para agenda que já saiu do rascunho). */
  statuses: readonly AgendaStatus[];
  /** Impedimentos para ATIVA (mensagens de validação); vazio = pode ativar. */
  activationIssues: string[];
  consent: ConsentCheck;
  statusError?: string;
  previewVersion: unknown;
  onStatus: (status: AgendaStatus) => void;
}

const STATUS_HINT: Record<AgendaStatus, string> = {
  DRAFT: "Fica salva e visível só aqui; o site não oferece horários.",
  ACTIVE: "O site passa a oferecer os horários aos doadores.",
  INACTIVE: "Sai do site; agendamentos existentes são mantidos.",
};

const Item: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-0.5 sm:gap-2 py-1.5">
    <dt className="text-xs font-black uppercase tracking-wider text-slate-600">{label}</dt>
    <dd className="text-sm text-slate-800 break-words">{children}</dd>
  </div>
);

/** Etapa final: resumo do que foi configurado, pré-visualização dos horários e escolha da situação. */
export const ReviewStep: React.FC<ReviewStepProps> = ({ form, agenda, units, services, statuses, activationIssues, consent, statusError, previewVersion, onStatus }) => {
  const unit = units.find((u) => String(u.id) === form.unitId)?.name ?? `Unidade #${form.unitId}`;
  const service = services.find((s) => String(s.id) === form.serviceId)?.name ?? `Serviço #${form.serviceId}`;
  const policy = effectivePolicy(form);
  const asked = CONFIGURABLE_DONOR_FIELDS
    .map((k) => [k, effectiveChoice(form, k)] as const)
    .filter(([, v]) => v !== "OFF")
    .map(([k, v]) => `${DONOR_FIELD_LABEL[k]} (${v === "REQUIRED" ? "obrigatório" : "opcional"})`);
  const notifyOnly = policy.confirmationMode === "NOTIFY_ONLY";
  const windows = groupRegras(agenda.regras ?? []);
  const rules = windows.length;
  const blocks = agenda.bloqueios?.length ?? 0;
  const intervals = [...new Set(windows.map((w) => Number(w.slotIntervalMinutes)))].sort((a, b) => a - b);
  const consentBlocked = consent.issues.length > 0 || consent.loading;
  const canActivate = activationIssues.length === 0 && !consentBlocked;

  return (
    <div className="space-y-6">
      <section aria-labelledby="rv-summary-h" className="rounded-2xl border border-slate-200/60 bg-white/70 p-4">
        <h3 id="rv-summary-h" className="text-base font-black text-slate-800 mb-2">Resumo</h3>
        <dl className="divide-y divide-slate-100">
          <Item label="Agenda">{form.name} <span className="font-mono text-xs text-slate-600">/{form.slug}</span></Item>
          <Item label="Unidade e serviço">{unit} · {service}</Item>
          <Item label="Capacidade">
            {form.slotCapacity} vaga(s)/horário{form.dailyCapacity ? ` · ${form.dailyCapacity}/dia` : ""} · até {form.maxAdvanceDays} dia(s) de antecedência
          </Item>
          <Item label="Horários">
            {rules > 0 ? `${rules} janela(s) de atendimento, intervalo de ${intervals.join(" / ")} min` : "Nenhuma janela cadastrada"} · {blocks} bloqueio(s)
          </Item>
          <Item label="Público">{ageSummary(agePolicyOf(form))}</Item>
          <Item label="Dados do doador">Nome{asked.length ? `, ${asked.join(", ")}` : ""}</Item>
          <Item label="E-mail e confirmação">
            E-mail: {DONOR_EMAIL_MODE_LABEL[policy.donorEmailMode].toLowerCase()} · {CONFIRMATION_MODE_LABEL[policy.confirmationMode]}
          </Item>
          <Item label="Triagem">{agenda.publishedQuestionnaireId ? "Questionário publicado" : "Sem questionário publicado"}</Item>
        </dl>
      </section>

      {notifyOnly && (
        <div role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            <strong>Sem confirmação por e-mail:</strong> a vaga é definitiva ao agendar, e o site público precisa enviar captchaToken e exibir o manageToken
            (código de gestão) ao doador. O e-mail, quando houver, é enviado em melhor esforço.
          </p>
        </div>
      )}

      <section aria-labelledby="rv-prev-h">
        <h3 id="rv-prev-h" className="text-base font-black text-slate-800 mb-2">Pré-visualização dos horários</h3>
        <AgendaPreview agendaId={agenda.id} version={previewVersion} />
      </section>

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
        <RadioGroup value={form.status} onValueChange={(v) => onStatus(v as AgendaStatus)} className="grid gap-2"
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
        {form.status === "ACTIVE" && !canActivate && (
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
        {form.status === "ACTIVE" && canActivate && (
          <p className="flex items-start gap-2 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            {rules > 0 ? "Tudo pronto para publicar." : "Pronta, mas sem horários cadastrados: ficará fora do ar no site até haver uma janela."}
          </p>
        )}
        <p className={hintCls}>Você pode mudar a situação depois, editando a agenda.</p>
      </fieldset>
    </div>
  );
};
