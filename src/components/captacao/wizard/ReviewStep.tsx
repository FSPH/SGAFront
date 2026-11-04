import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Service, Unit } from "@/services/adminService";
import { AGENDA_STATUS_LABEL, DONOR_FIELD_LABEL, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaPreview } from "../AgendaPreview";
import { agePolicyOf, ageSummary, fieldId, type FormState } from "../captacaoLogic";
import { errorCls, hintCls } from "../fieldStyles";

interface ReviewStepProps {
  form: FormState;
  agenda: Agenda;
  units: Unit[];
  services: Service[];
  /** Situações oferecidas (rascunho/ativa; inativa só para agenda que já saiu do rascunho). */
  statuses: readonly AgendaStatus[];
  /** Impedimentos para ATIVA (mensagens de validação); vazio = pode ativar. */
  activationIssues: string[];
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
export const ReviewStep: React.FC<ReviewStepProps> = ({ form, agenda, units, services, statuses, activationIssues, statusError, previewVersion, onStatus }) => {
  const unit = units.find((u) => String(u.id) === form.unitId)?.name ?? `Unidade #${form.unitId}`;
  const service = services.find((s) => String(s.id) === form.serviceId)?.name ?? `Serviço #${form.serviceId}`;
  const asked = (Object.entries(form.requiredFields) as [keyof FormState["requiredFields"], string][])
    .filter(([, v]) => v !== "OFF")
    .map(([k, v]) => `${DONOR_FIELD_LABEL[k]} (${v === "REQUIRED" ? "obrigatório" : "opcional"})`);
  const rules = agenda.regras?.length ?? 0;
  const blocks = agenda.bloqueios?.length ?? 0;
  const canActivate = activationIssues.length === 0;

  return (
    <div className="space-y-6">
      <section aria-labelledby="rv-summary-h" className="rounded-2xl border border-slate-200/60 bg-white/70 p-4">
        <h3 id="rv-summary-h" className="text-base font-black text-slate-800 mb-2">Resumo</h3>
        <dl className="divide-y divide-slate-100">
          <Item label="Agenda">{form.name} <span className="font-mono text-xs text-slate-600">/{form.slug}</span></Item>
          <Item label="Unidade e serviço">{unit} · {service}</Item>
          <Item label="Capacidade">
            {form.slotIntervalMinutes} min · {form.slotCapacity} vaga(s)/horário{form.dailyCapacity ? ` · ${form.dailyCapacity}/dia` : ""} · até {form.maxAdvanceDays} dia(s) de antecedência
          </Item>
          <Item label="Horários">{rules > 0 ? `${rules} janela(s) de atendimento` : "Nenhuma janela cadastrada"} · {blocks} bloqueio(s)</Item>
          <Item label="Público">{ageSummary(agePolicyOf(form))}</Item>
          <Item label="Dados do doador">Nome e e-mail{asked.length ? `, ${asked.join(", ")}` : ""}</Item>
          <Item label="Triagem">{agenda.publishedQuestionnaireId ? "Questionário publicado" : "Sem questionário publicado"}</Item>
        </dl>
      </section>

      <section aria-labelledby="rv-prev-h">
        <h3 id="rv-prev-h" className="text-base font-black text-slate-800 mb-2">Pré-visualização dos horários</h3>
        <AgendaPreview agendaId={agenda.id} version={previewVersion} />
      </section>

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
              <ul className="list-disc pl-5">{activationIssues.map((m) => <li key={m}>{m}</li>)}</ul>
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
