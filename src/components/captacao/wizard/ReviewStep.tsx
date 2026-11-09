import React from "react";
import { Info } from "lucide-react";
import type { Service, Unit } from "@/services/adminService";
import { CONFIGURABLE_DONOR_FIELDS, CONFIRMATION_MODE_LABEL, DONOR_EMAIL_MODE_LABEL, DONOR_FIELD_LABEL, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaPreview } from "../AgendaPreview";
import { agePolicyOf, ageSummary, effectiveChoice, effectivePolicy, emailTemplatesShown, groupRegras, type FormState } from "../captacaoLogic";
import { StatusSection, type ConsentCheck } from "./StatusSection";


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
  const shownEmails = emailTemplatesShown(form);
  const customEmails = [
    ...(shownEmails.confirmRequest && (form.confirmRequestSubject.trim() || form.confirmRequestBody.trim()) ? ["pedido de confirmação"] : []),
    ...(shownEmails.confirmed && (form.confirmedSubject.trim() || form.confirmedBody.trim()) ? ["agendamento confirmado"] : []),
  ];
  const notifyOnly =policy.confirmationMode === "NOTIFY_ONLY";
  const windows = groupRegras(agenda.regras ?? []);
  const rules = windows.length;
  const blocks = agenda.bloqueios?.length ?? 0;
  const intervals = [...new Set(windows.map((w) => Number(w.slotIntervalMinutes)))].sort((a, b) => a - b);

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
          <Item label="Textos dos e-mails">
            {customEmails.length > 0 ? `Texto personalizado: ${customEmails.join(" e ")}` : "Texto padrão do sistema"}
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

      <StatusSection status={form.status} statuses={statuses} activationIssues={activationIssues} consent={consent} statusError={statusError}
        windowCount={rules} footerHint="Você pode mudar a situação depois, editando a agenda." onStatus={onStatus} />
    </div>
  );
};
