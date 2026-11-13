import React, { useMemo } from "react";
import { AlertTriangle, Lock, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Service, Unit } from "@/services/adminService";
import {
  CONFIGURABLE_DONOR_FIELDS, CONFIRMATION_MODES, CONFIRMATION_MODE_LABEL, DONOR_EMAIL_MODES, DONOR_EMAIL_MODE_LABEL, DONOR_FIELD_LABEL, LIMITS,
  cpfRequiredByEmailMode, hasAgePolicy, type ConfirmationMode, type DonorEmailMode, type EmailTemplateKind,
} from "@/shared/captacao";
import {
  agePolicyOf, ageSummary, effectiveChoice, effectivePolicy, emailTemplatesShown, emailTextMax, emailTextVars, fieldId, slugify, type EmailTextField, type FieldChoice, type FormState,
} from "../captacaoLogic";
import { errorCls, formLabelCls, hintCls } from "../fieldStyles";
import { timezoneOptionsFor } from "../timezones";

/** Contrato comum das etapas de formulário: estado único no wizard, `patch` limpa o erro dos campos alterados. */
export interface StepProps {
  form: FormState;
  errors: Record<string, string>;
  patch: (changes: Partial<FormState>) => void;
}

/** Atributos de acessibilidade/erro e helpers visuais compartilhados pelas etapas. */
function useFieldKit(form: FormState, errors: Record<string, string>, patch: StepProps["patch"]) {
  const errProps = (path: string, hint?: boolean) => ({
    id: fieldId(path),
    "aria-invalid": !!errors[path] || undefined,
    "aria-describedby": [hint ? `${fieldId(path)}-hint` : "", errors[path] ? `${fieldId(path)}-err` : ""].filter(Boolean).join(" ") || undefined,
  });
  const renderErr = (path: string) => (errors[path] ? <p id={`${fieldId(path)}-err`} className={errorCls}>{errors[path]}</p> : null);
  const inputCls = (path: string) => `h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold ${errors[path] ? "border-red-500" : ""}`;

  const numberField = (path: keyof FormState & string, label: string, hint?: string, placeholder?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId(path)} className={formLabelCls}>{label}</Label>
      <Input {...errProps(path, !!hint)} inputMode="numeric" value={form[path] as string} placeholder={placeholder} className={inputCls(path)}
        onChange={(e) => patch({ [path]: e.target.value.replace(/\D/g, "") })} />
      {hint && <p id={`${fieldId(path)}-hint`} className={hintCls}>{hint}</p>}
      {renderErr(path)}
    </div>
  );
  return { errProps, renderErr, inputCls, numberField };
}

// ─── Etapa 1: dados gerais ──────────────────────────────────────────────────

interface GeneralStepProps extends StepProps {
  units: Unit[];
  services: Service[];
  /** O endereço público deixou de acompanhar o nome (editado à mão ou agenda já criada). */
  slugTouched: boolean;
  onSlugTouched: () => void;
  /** Campos que não podem ser trocados (ex.: unidade, serviço e fuso definidos pela campanha de origem). */
  lockedFields?: readonly LockableAgendaField[];
  /** Explicação exibida no topo quando há campos travados (ex.: por que a agenda de campanha não os troca). */
  lockedNote?: string;
}

export type LockableAgendaField = "unitId" | "serviceId" | "timezone";

export const GeneralStep: React.FC<GeneralStepProps> = ({ form, errors, patch, units, services, slugTouched, onSlugTouched, lockedFields = [], lockedNote }) => {
  const { errProps, renderErr, inputCls } = useFieldKit(form, errors, patch);
  const unitLocked = lockedFields.includes("unitId");
  const serviceLocked = lockedFields.includes("serviceId");
  const timezoneLocked = lockedFields.includes("timezone");
  const unitServices = useMemo(
    () => services.filter((s) => s.unit_id === Number(form.unitId) && (s.is_active !== 0 || String(s.id) === form.serviceId)),
    [services, form.unitId, form.serviceId],
  );

  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className="text-base font-black text-slate-800 mb-2">Dados gerais</legend>
      {lockedNote && lockedFields.length > 0 && (
        <p role="note" className="md:col-span-2 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{lockedNote}</p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("name")} className={formLabelCls}>Nome *</Label>
        <Input {...errProps("name")} value={form.name} maxLength={120} className={inputCls("name")} placeholder="Ex.: Doação de sangue — Hemocentro"
          onChange={(e) => patch({ name: e.target.value, ...(slugTouched ? {} : { slug: slugify(e.target.value) }) })} />
        {renderErr("name")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("slug")} className={formLabelCls}>Endereço público (slug) *</Label>
        <Input {...errProps("slug", true)} value={form.slug} maxLength={80} className={`${inputCls("slug")} font-mono`}
          onChange={(e) => { onSlugTouched(); patch({ slug: e.target.value.toLowerCase() }); }} />
        <p id={`${fieldId("slug")}-hint`} className={hintCls}>Usado pelo site: /agendas/{form.slug || "…"}. Mudar quebra links já divulgados.</p>
        {renderErr("slug")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("unitId")} className={formLabelCls}>Unidade *</Label>
        <Select value={form.unitId} disabled={unitLocked} onValueChange={(v) => patch({
          unitId: v,
          serviceId: services.some((s) => String(s.id) === form.serviceId && s.unit_id === Number(v)) ? form.serviceId : "",
        })}>
          <SelectTrigger {...errProps("unitId")} className={`w-full ${inputCls("unitId")}`}>
            <SelectValue placeholder="Selecione a unidade…" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-slate-100 shadow-xl">
            {units.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {unitLocked && <p className={hintCls}>Definida pela campanha de origem.</p>}
        {renderErr("unitId")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("serviceId")} className={formLabelCls}>Serviço da unidade *</Label>
        <Select value={form.serviceId} onValueChange={(v) => patch({ serviceId: v })} disabled={!form.unitId || serviceLocked}>
          <SelectTrigger {...errProps("serviceId", true)} className={`w-full ${inputCls("serviceId")}`}>
            <SelectValue placeholder={form.unitId ? "Selecione o serviço…" : "Escolha a unidade primeiro"} />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-slate-100 shadow-xl">
            {unitServices.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p id={`${fieldId("serviceId")}-hint`} className={hintCls}>
          {serviceLocked ? "Definido pela campanha de origem." : form.unitId && unitServices.length === 0 ? "Esta unidade não tem serviços ativos." : "Só aparecem serviços ativos da unidade escolhida."}
        </p>
        {renderErr("serviceId")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("timezone")} className={formLabelCls}>Fuso horário *</Label>
        <Select value={form.timezone} disabled={timezoneLocked} onValueChange={(v) => patch({ timezone: v })}>
          <SelectTrigger {...errProps("timezone", timezoneLocked)} className={`w-full ${inputCls("timezone")}`}>
            <SelectValue placeholder="Selecione o fuso horário…" />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-slate-100 shadow-xl">
            {timezoneOptionsFor(form.timezone).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {timezoneLocked && <p id={`${fieldId("timezone")}-hint`} className={hintCls}>Definido pela campanha de origem.</p>}
        {renderErr("timezone")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("description")} className={formLabelCls}>Descrição</Label>
        <Textarea {...errProps("description")} value={form.description} maxLength={2000} rows={2} className="rounded-xl border-slate-200 bg-slate-50"
          onChange={(e) => patch({ description: e.target.value })} />
        {renderErr("description")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("instructions")} className={formLabelCls}>Instruções (vão no e-mail de confirmação)</Label>
        <Textarea {...errProps("instructions")} value={form.instructions} maxLength={5000} rows={4} className="rounded-xl border-slate-200 bg-slate-50"
          placeholder="Ex.: traga documento com foto, alimente-se antes…" onChange={(e) => patch({ instructions: e.target.value })} />
        {renderErr("instructions")}
      </div>
    </fieldset>
  );
};

// ─── Etapa 2: capacidade e antecedência ─────────────────────────────────────

export const CapacityStep: React.FC<StepProps> = ({ form, errors, patch }) => {
  const { numberField } = useFieldKit(form, errors, patch);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className="text-base font-black text-slate-800 mb-2">Capacidade e antecedência</legend>
      <p className={`md:col-span-2 ${hintCls}`}>O intervalo entre horários é definido em cada janela de atendimento (Horários).</p>
      {numberField("slotCapacity", "Vagas por horário *", "Padrão da agenda; cada janela pode ter o seu valor.")}
      {numberField("dailyCapacity", "Vagas por dia", "Vazio = sem limite diário.", "Sem limite")}
      {numberField("minAdvanceMinutes", "Antecedência mínima (min) *", "Ex.: 120 = agendar até 2 h antes.")}
      {numberField("maxAdvanceDays", "Antecedência máxima (dias) *", `De ${LIMITS.maxAdvanceDays.min} a ${LIMITS.maxAdvanceDays.max}.`)}
    </fieldset>
  );
};

// ─── Etapa 5: público e dados do doador ─────────────────────────────────────

const EMAIL_MODE_HELP: Record<DonorEmailMode, string> = {
  REQUIRED: "O doador informa o e-mail ao agendar. É o único modo que permite confirmar o agendamento por e-mail.",
  OPTIONAL: "O doador pode informar o e-mail; se informar, recebe as instruções por ele. Sem e-mail, o CPF identifica o doador.",
  OFF: "O e-mail nem é pedido ao doador. Sem e-mail, o CPF identifica o doador.",
};

const CONFIRMATION_HELP: Record<ConfirmationMode, string> = {
  EMAIL_CONFIRM: "O agendamento fica pendente e segura a vaga até o doador clicar no link enviado por e-mail (ou o prazo vencer). Exige SMTP configurado.",
  NOTIFY_ONLY: "A vaga é definitiva assim que o doador agenda, sem confirmar nada. O doador recebe o código de gestão na tela (para consultar ou cancelar). "
    + "O site público passa a exigir CAPTCHA. O e-mail com as instruções, quando houver, é enviado em melhor esforço (SMTP): se falhar, o agendamento vale mesmo assim.",
};

/** Seção "E-mail e confirmação": a combinação válida é forçada pela UI (OFF/OPCIONAL só com "Só enviar instruções"). */
const DeliveryPolicySection: React.FC<StepProps> = ({ form, errors, patch }) => {
  const { errProps, renderErr } = useFieldKit(form, errors, patch);
  const policy = effectivePolicy(form);
  const confirmLocked = policy.donorEmailMode !== "REQUIRED";
  const emailHelpId = `${fieldId("donorEmailMode")}-help`;
  const confirmHelpId = `${fieldId("confirmationMode")}-help`;
  const emailProps = errProps("donorEmailMode");
  const confirmProps = errProps("confirmationMode");

  return (
    <fieldset className="space-y-4 border-t border-slate-100 pt-4">
      <legend className="text-base font-black text-slate-800 mb-1">E-mail e confirmação</legend>

      <div className="space-y-1.5">
        <span id={`${fieldId("donorEmailMode")}-label`} className="block text-sm font-bold text-slate-700">E-mail do doador</span>
        <RadioGroup aria-labelledby={`${fieldId("donorEmailMode")}-label`} value={policy.donorEmailMode} className="flex flex-wrap gap-4 w-auto"
          {...emailProps} aria-describedby={[emailProps["aria-describedby"], emailHelpId].filter(Boolean).join(" ")}
          onValueChange={(v) => {
            const mode = v as DonorEmailMode;
            patch({ donorEmailMode: mode, ...(mode !== "REQUIRED" ? { confirmationMode: "NOTIFY_ONLY" as const } : {}) });
          }}>
          {DONOR_EMAIL_MODES.map((mode) => (
            <span key={mode} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
              <RadioGroupItem value={mode} id={`${fieldId("donorEmailMode")}-${mode}`} />
              <Label htmlFor={`${fieldId("donorEmailMode")}-${mode}`} className="text-sm font-medium text-slate-700">{DONOR_EMAIL_MODE_LABEL[mode]}</Label>
            </span>
          ))}
        </RadioGroup>
        <p id={emailHelpId} className={hintCls}>{EMAIL_MODE_HELP[policy.donorEmailMode]}</p>
        {renderErr("donorEmailMode")}
      </div>

      <div className="space-y-1.5">
        <span id={`${fieldId("confirmationMode")}-label`} className="block text-sm font-bold text-slate-700">Confirmação do agendamento</span>
        <RadioGroup aria-labelledby={`${fieldId("confirmationMode")}-label`} value={policy.confirmationMode} className="flex flex-wrap gap-4 w-auto"
          {...confirmProps} aria-describedby={[confirmProps["aria-describedby"], confirmHelpId].filter(Boolean).join(" ")}
          onValueChange={(v) => patch({ confirmationMode: v as ConfirmationMode })}>
          {CONFIRMATION_MODES.map((mode) => {
            const disabled = mode === "EMAIL_CONFIRM" && confirmLocked;
            return (
              <span key={mode} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
                <RadioGroupItem value={mode} id={`${fieldId("confirmationMode")}-${mode}`} disabled={disabled} />
                <Label htmlFor={`${fieldId("confirmationMode")}-${mode}`} className={`text-sm font-medium ${disabled ? "text-slate-500" : "text-slate-700"}`}>
                  {CONFIRMATION_MODE_LABEL[mode]}
                </Label>
              </span>
            );
          })}
        </RadioGroup>
        {confirmLocked && (
          <p className="flex items-start gap-1.5 text-[11px] font-bold text-slate-700">
            <Lock className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
            Confirmar por e-mail exige o e-mail obrigatório.
          </p>
        )}
        <p id={confirmHelpId} className={hintCls}>{CONFIRMATION_HELP[policy.confirmationMode]}</p>
        {renderErr("confirmationMode")}
      </div>
    </fieldset>
  );
};

// ─── Textos dos e-mails (por agenda) ────────────────────────────────────────

interface EmailTemplateCopy {
  title: string;
  subjectField: EmailTextField;
  bodyField: EmailTextField;
  defaultSubject: string;
  defaultBody: string;
  /** Avisos fixos (o que o sistema sempre acrescenta / restrições do destinatário). */
  notes: string[];
  warning?: string;
}

/** Texto padrão mostrado como placeholder: espelha os e-mails do sistema (variáveis no lugar dos dados reais). */
const EMAIL_TEMPLATE_COPY: Record<EmailTemplateKind, EmailTemplateCopy> = {
  confirmRequest: {
    title: "E-mail 1: pedido de confirmação",
    subjectField: "confirmRequestSubject",
    bodyField: "confirmRequestBody",
    defaultSubject: "Confirme seu agendamento - {agenda}",
    defaultBody: "Olá!\n\nRecebemos um pedido de agendamento em \"{agenda}\" para {data_hora}.\nPara confirmar, acesse o link abaixo até {prazo}:\n{link}",
    notes: [
      "O aviso \"se você não fez este pedido, ignore\" e o rodapé automático são fixos e sempre incluídos.",
      "Sem {link} no texto, o sistema anexa o link de confirmação ao final.",
      "Endereços escritos à mão (http://, www., mailto:, tel:) não são aceitos: o link é sempre o do sistema, via {link}.",
    ],
    warning: "Este e-mail vai para um endereço ainda não verificado: não use dados do doador nem informação sensível (instruções, orientações de saúde).",
  },
  confirmed: {
    title: "E-mail 2: agendamento confirmado",
    subjectField: "confirmedSubject",
    bodyField: "confirmedBody",
    defaultSubject: "Agendamento confirmado - {agenda}",
    defaultBody: "Olá, {nome}!\n\nSeu agendamento em \"{agenda}\" está confirmado para {data_hora}.\n\nPara consultar ou cancelar o agendamento, acesse:\n{link}",
    notes: [
      "As \"Instruções\" da etapa Dados gerais são sempre anexadas ao final e o rodapé automático é fixo.",
      "Sem {link} no texto, o sistema anexa o link de consulta/cancelamento ao final (quando houver).",
      "Endereços escritos à mão (http://, www., mailto:, tel:) não são aceitos: o link é sempre o do sistema, via {link}.",
    ],
  },
};

const EmailTemplateBlock: React.FC<StepProps & { kind: EmailTemplateKind }> = ({ form, errors, patch, kind }) => {
  const { errProps, renderErr, inputCls } = useFieldKit(form, errors, patch);
  const copy = EMAIL_TEMPLATE_COPY[kind];
  const subjectId = fieldId(copy.subjectField);
  const bodyId = fieldId(copy.bodyField);
  const subject = form[copy.subjectField];
  const body = form[copy.bodyField];
  const counter = (len: number, max: number) => (
    <span className={`text-[11px] tabular-nums ${len > max ? "font-bold text-red-700" : "text-slate-600"}`}>{len}/{max}</span>
  );
  const describe = (path: string) => [`${fieldId(path)}-count`, `${fieldId(path)}-vars`, errors[path] ? `${fieldId(path)}-err` : ""].filter(Boolean).join(" ");
  const varList = (field: EmailTextField) => (
    <p id={`${fieldId(field)}-vars`} className={hintCls}>
      Variáveis permitidas (escreva exatamente assim):{" "}
      {emailTextVars(field).map((v) => <code key={v} className="mr-1 rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">{`{${v}}`}</code>)}
    </p>
  );
  const subjectMax = emailTextMax(copy.subjectField);
  const bodyMax = emailTextMax(copy.bodyField);

  return (
    <section aria-labelledby={`${bodyId}-title`} className="space-y-3 rounded-xl border border-slate-200 bg-white/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={`${bodyId}-title`} className="text-sm font-black text-slate-800">{copy.title}</h4>
        <Button type="button" variant="outline" size="sm" className="min-h-[44px] sm:min-h-8" disabled={!subject && !body}
          aria-label={`Restaurar texto padrão: ${copy.title}`}
          onClick={() => patch({ [copy.subjectField]: "", [copy.bodyField]: "" })}>
          <RotateCcw aria-hidden="true" /> Restaurar padrão
        </Button>
      </div>
      {copy.warning && (
        <p role="note" className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs font-medium text-amber-900">
          <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
          {copy.warning}
        </p>
      )}
      <div className="space-y-1.5">
        <div className="flex items-end justify-between gap-2">
          <Label htmlFor={subjectId} className={formLabelCls}>Assunto</Label>
          <span id={`${subjectId}-count`}>{counter(subject.length, subjectMax)}</span>
        </div>
        <Input {...errProps(copy.subjectField)} aria-describedby={describe(copy.subjectField)} value={subject} maxLength={subjectMax}
          placeholder={copy.defaultSubject} className={inputCls(copy.subjectField)} onChange={(e) => patch({ [copy.subjectField]: e.target.value })} />
        {varList(copy.subjectField)}
        {renderErr(copy.subjectField)}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-end justify-between gap-2">
          <Label htmlFor={bodyId} className={formLabelCls}>Texto do e-mail</Label>
          <span id={`${bodyId}-count`}>{counter(body.length, bodyMax)}</span>
        </div>
        <Textarea {...errProps(copy.bodyField)} aria-describedby={describe(copy.bodyField)} value={body} maxLength={bodyMax} rows={7}
          placeholder={copy.defaultBody} className="rounded-xl border-slate-200 bg-slate-50" onChange={(e) => patch({ [copy.bodyField]: e.target.value })} />
        {varList(copy.bodyField)}
        {renderErr(copy.bodyField)}
      </div>

      <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-slate-600">
        {copy.notes.map((n) => <li key={n}>{n}</li>)}
      </ul>
    </section>
  );
};

/** Seção "Textos dos e-mails": cada bloco só aparece se a política efetiva envia aquele e-mail. */
const EmailTemplatesSection: React.FC<StepProps> = (props) => {
  const shown = emailTemplatesShown(props.form);
  if (!shown.confirmRequest && !shown.confirmed) return null;
  return (
    <fieldset className="space-y-4 border-t border-slate-100 pt-4">
      <legend className="text-base font-black text-slate-800 mb-1">Textos dos e-mails</legend>
      <p className={hintCls}>
        Opcional. Campo vazio = texto padrão do sistema (mostrado em cinza). As mudanças valem só para e-mails novos; os já enviados ou na fila não mudam.
      </p>
      {shown.confirmRequest && <EmailTemplateBlock {...props} kind="confirmRequest" />}
      {shown.confirmed && <EmailTemplateBlock {...props} kind="confirmed" />}
    </fieldset>
  );
};

export const AudienceStep: React.FC<StepProps> = ({ form, errors, patch }) => {
  const { errProps, renderErr, numberField } = useFieldKit(form, errors, patch);
  const policy = agePolicyOf(form);
  const birthDateLocked = hasAgePolicy(policy);

  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <legend className="text-base font-black text-slate-800 mb-2">Idade e menores</legend>
        {numberField("minAge", "Idade mínima", `De ${LIMITS.age.min} a ${LIMITS.age.max}. Vazio = sem mínimo próprio.`, "Sem mínimo")}
        {numberField("maxAge", "Idade máxima", `De ${LIMITS.age.min} a ${LIMITS.age.max}. Vazio = sem limite.`, "Sem limite")}
        <div className="space-y-1.5">
          <span className={`block ${formLabelCls}`} aria-hidden="true">Menores de {LIMITS.adultAge}</span>
          <div className="flex items-start gap-2 min-h-[44px] pt-2">
            <Checkbox id={fieldId("acceptsMinors")} checked={form.acceptsMinors} aria-describedby={`${fieldId("acceptsMinors")}-hint`}
              onCheckedChange={(v) => patch({ acceptsMinors: v === true })} />
            <Label htmlFor={fieldId("acceptsMinors")} className="text-sm text-slate-700 font-medium leading-snug">
              Aceita menores de {LIMITS.adultAge} anos
            </Label>
          </div>
          <p id={`${fieldId("acceptsMinors")}-hint`} className={hintCls}>O doador menor precisa da autorização do responsável.</p>
          {renderErr("acceptsMinors")}
        </div>
        <p className="md:col-span-3 text-xs font-bold text-slate-700" aria-live="polite">{ageSummary(policy)}</p>
      </fieldset>

      <DeliveryPolicySection form={form} errors={errors} patch={patch} />

      <EmailTemplatesSection form={form} errors={errors} patch={patch} />

      <fieldset className="space-y-3 border-t border-slate-100 pt-4">
        <legend className="text-base font-black text-slate-800 mb-1">Dados pedidos ao doador</legend>
        <p className={hintCls}>O nome é sempre obrigatório; o e-mail segue a seção acima. Peça só o necessário (LGPD): o que não for pedido não é aceito pela API.</p>
        {CONFIGURABLE_DONOR_FIELDS.map((field) => {
          const path = `requiredFields.${field}`;
          const labelId = `${fieldId(path)}-label`;
          const cpfLocked = field === "cpf" && cpfRequiredByEmailMode(form.donorEmailMode);
          const locked = (field === "birthDate" && birthDateLocked) || cpfLocked;
          const lockHintId = `${fieldId(path)}-lock`;
          const ep = errProps(path);
          return (
            <div key={field} className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <span id={labelId} className="w-40 text-sm font-bold text-slate-700">{DONOR_FIELD_LABEL[field]}</span>
              <RadioGroup aria-labelledby={labelId} value={effectiveChoice(form, field)} className="flex flex-wrap gap-4 w-auto"
                {...ep} aria-describedby={[ep["aria-describedby"], locked ? lockHintId : ""].filter(Boolean).join(" ") || undefined}
                disabled={locked}
                onValueChange={(v) => patch({ requiredFields: { ...form.requiredFields, [field]: v as FieldChoice } })}>
                {([["REQUIRED", "Obrigatório"], ["OPTIONAL", "Opcional"], ["OFF", "Não pedir"]] as const).map(([value, label]) => (
                  <span key={value} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
                    <RadioGroupItem value={value} id={`${fieldId(path)}-${value}`} />
                    <Label htmlFor={`${fieldId(path)}-${value}`} className={`text-sm font-medium ${locked ? "text-slate-600" : "text-slate-700"}`}>{label}</Label>
                  </span>
                ))}
              </RadioGroup>
              {locked && (
                <p id={lockHintId} className="basis-full flex items-start gap-1.5 text-[11px] font-bold text-slate-700">
                  <Lock className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
                  {cpfLocked
                    ? "Sempre obrigatório sem e-mail obrigatório: sem e-mail, o CPF identifica o doador."
                    : "Sempre obrigatória enquanto houver idade mínima, idade máxima ou aceite de menores: a idade é conferida no dia do horário."}
                </p>
              )}
              {renderErr(path)}
            </div>
          );
        })}
      </fieldset>
    </div>
  );
};
