import React, { useMemo } from "react";
import { History, Lock } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Service, Unit } from "@/services/adminService";
import { CONFIGURABLE_DONOR_FIELDS, DONOR_FIELD_LABEL, LIMITS, allowsMinors, hasAgePolicy, type Agenda } from "@/shared/captacao";
import { CONSENT_TEXTS, agePolicyOf, ageSummary, effectiveChoice, fieldId, slugify, type FieldChoice, type FormState } from "../captacaoLogic";
import { errorCls, formLabelCls, hintCls } from "../fieldStyles";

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
}

export const GeneralStep: React.FC<GeneralStepProps> = ({ form, errors, patch, units, services, slugTouched, onSlugTouched }) => {
  const { errProps, renderErr, inputCls } = useFieldKit(form, errors, patch);
  const unitServices = useMemo(
    () => services.filter((s) => s.unit_id === Number(form.unitId) && (s.is_active !== 0 || String(s.id) === form.serviceId)),
    [services, form.unitId, form.serviceId],
  );

  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className="text-base font-black text-slate-800 mb-2">Dados gerais</legend>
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
        <Select value={form.unitId} onValueChange={(v) => patch({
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
        {renderErr("unitId")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("serviceId")} className={formLabelCls}>Serviço da unidade *</Label>
        <Select value={form.serviceId} onValueChange={(v) => patch({ serviceId: v })} disabled={!form.unitId}>
          <SelectTrigger {...errProps("serviceId", true)} className={`w-full ${inputCls("serviceId")}`}>
            <SelectValue placeholder={form.unitId ? "Selecione o serviço…" : "Escolha a unidade primeiro"} />
          </SelectTrigger>
          <SelectContent className="rounded-xl border-slate-100 shadow-xl">
            {unitServices.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <p id={`${fieldId("serviceId")}-hint`} className={hintCls}>
          {form.unitId && unitServices.length === 0 ? "Esta unidade não tem serviços ativos." : "Só aparecem serviços ativos da unidade escolhida."}
        </p>
        {renderErr("serviceId")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("timezone")} className={formLabelCls}>Fuso horário *</Label>
        <Input {...errProps("timezone")} value={form.timezone} maxLength={64} className={`${inputCls("timezone")} font-mono`}
          onChange={(e) => patch({ timezone: e.target.value })} />
        {renderErr("timezone")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("description")} className={formLabelCls}>Descrição</Label>
        <Textarea {...errProps("description")} value={form.description} maxLength={2000} rows={2} className="rounded-xl border-slate-200 bg-slate-50"
          onChange={(e) => patch({ description: e.target.value })} />
        {renderErr("description")}
      </div>
    </fieldset>
  );
};

// ─── Etapa 2: capacidade e antecedência ─────────────────────────────────────

export const CapacityStep: React.FC<StepProps> = ({ form, errors, patch }) => {
  const { numberField } = useFieldKit(form, errors, patch);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <legend className="text-base font-black text-slate-800 mb-2">Capacidade e antecedência</legend>
      {numberField("slotIntervalMinutes", "Intervalo entre horários (min) *", "Ex.: 15 gera 08:00, 08:15, 08:30…")}
      {numberField("slotCapacity", "Vagas por horário *")}
      {numberField("dailyCapacity", "Vagas por dia", "Vazio = sem limite diário.", "Sem limite")}
      {numberField("minAdvanceMinutes", "Antecedência mínima (min) *", "Ex.: 120 = agendar até 2 h antes.")}
      {numberField("maxAdvanceDays", "Antecedência máxima (dias) *", `De ${LIMITS.maxAdvanceDays.min} a ${LIMITS.maxAdvanceDays.max}.`)}
    </fieldset>
  );
};

// ─── Etapa 5: público e dados do doador ─────────────────────────────────────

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

      <fieldset className="space-y-3 border-t border-slate-100 pt-4">
        <legend className="text-base font-black text-slate-800 mb-1">Dados pedidos ao doador</legend>
        <p className={hintCls}>Nome e e-mail são sempre obrigatórios. Peça só o necessário (LGPD): o que não for pedido não é aceito pela API.</p>
        {CONFIGURABLE_DONOR_FIELDS.map((field) => {
          const path = `requiredFields.${field}`;
          const labelId = `${fieldId(path)}-label`;
          const locked = field === "birthDate" && birthDateLocked;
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
                  Sempre obrigatória enquanto houver idade mínima, idade máxima ou aceite de menores: a idade é conferida no dia do horário.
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

// ─── Etapa 6: textos e consentimento ────────────────────────────────────────

interface TextsStepProps extends StepProps {
  /** Agenda já gravada (base para detectar textos alterados e saber se há questionário publicado). */
  agenda: Agenda | null;
}

export const TextsStep: React.FC<TextsStepProps> = ({ form, errors, patch, agenda }) => {
  const { errProps, renderErr, inputCls } = useFieldKit(form, errors, patch);
  const policy = agePolicyOf(form);
  const minors = allowsMinors(policy);
  const isActive = form.status === "ACTIVE";
  const healthRequired = isActive && agenda?.publishedQuestionnaireId != null;
  const guardianRequired = isActive && minors;
  const noticeLength = form.privacyNotice.trim().length;
  /** Textos de consentimento alterados em relação ao gravado (o back sobe a versão se o admin não a trocar). */
  const changedTexts = agenda
    ? CONSENT_TEXTS.filter(([k]) => (form[k].trim() || null) !== (agenda[k] ?? null)).map(([, label]) => label)
    : [];
  const versionEdited = !!agenda && form.consentVersion.trim() !== agenda.consentVersion;

  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className="text-base font-black text-slate-800 mb-2">Textos ao doador</legend>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("instructions")} className={formLabelCls}>Instruções (vão no e-mail de confirmação)</Label>
        <Textarea {...errProps("instructions")} value={form.instructions} maxLength={5000} rows={4} className="rounded-xl border-slate-200 bg-slate-50"
          placeholder="Ex.: traga documento com foto, alimente-se antes…" onChange={(e) => patch({ instructions: e.target.value })} />
        {renderErr("instructions")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("privacyNotice")} className={formLabelCls}>Aviso de privacidade{isActive ? " *" : ""}</Label>
        <Textarea {...errProps("privacyNotice", true)} value={form.privacyNotice} maxLength={10000} rows={4} className="rounded-xl border-slate-200 bg-slate-50"
          onChange={(e) => patch({ privacyNotice: e.target.value })} />
        <p id={`${fieldId("privacyNotice")}-hint`} className={hintCls}>
          O doador precisa aceitar este texto. Para ativar a agenda: ao menos {LIMITS.privacyNoticeMin} caracteres
          {" "}({noticeLength < LIMITS.privacyNoticeMin ? `${noticeLength}/${LIMITS.privacyNoticeMin}` : `${noticeLength} caracteres, ok`}).
        </p>
        {renderErr("privacyNotice")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("healthConsentText")} className={formLabelCls}>Consentimento de dados de saúde{healthRequired ? " *" : ""}</Label>
        <Textarea {...errProps("healthConsentText", true)} value={form.healthConsentText} maxLength={LIMITS.consentTextMax} rows={3}
          className="rounded-xl border-slate-200 bg-slate-50" onChange={(e) => patch({ healthConsentText: e.target.value })} />
        <p id={`${fieldId("healthConsentText")}-hint`} className={hintCls}>
          Aceite específico exibido com o questionário de triagem (dado sensível). Obrigatório para ativar uma agenda com questionário publicado
          e para publicar questionário numa agenda ativa.
        </p>
        {renderErr("healthConsentText")}
      </div>
      <div className="space-y-1.5 md:col-span-2">
        <Label htmlFor={fieldId("guardianConsentText")} className={formLabelCls}>Autorização do responsável{guardianRequired ? " *" : ""}</Label>
        <Textarea {...errProps("guardianConsentText", true)} value={form.guardianConsentText} maxLength={LIMITS.consentTextMax} rows={3}
          className="rounded-xl border-slate-200 bg-slate-50" onChange={(e) => patch({ guardianConsentText: e.target.value })} />
        <p id={`${fieldId("guardianConsentText")}-hint`} className={hintCls}>
          {minors
            ? `Exibido quando o doador tem menos de ${LIMITS.adultAge} anos no dia do horário. Obrigatório para ativar esta agenda.`
            : `Só é usado se a agenda aceitar menores de ${LIMITS.adultAge}.`}
        </p>
        {renderErr("guardianConsentText")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId("consentVersion")} className={formLabelCls}>Versão do consentimento *</Label>
        <Input {...errProps("consentVersion", true)} value={form.consentVersion} maxLength={40} className={inputCls("consentVersion")}
          onChange={(e) => patch({ consentVersion: e.target.value })} />
        <p id={`${fieldId("consentVersion")}-hint`} className={hintCls}>
          {agenda
            ? "Sobe sozinha ao salvar quando um dos três textos acima muda. Só altere à mão se precisar de uma numeração específica."
            : "Versão inicial dos três textos acima."}
        </p>
        {renderErr("consentVersion")}
      </div>
      {changedTexts.length > 0 && (
        <p role="status" className="md:col-span-2 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <History className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Você alterou: {changedTexts.join(", ")}.{" "}
            {versionEdited
              ? `A versão informada (${form.consentVersion.trim() || "vazia"}) será usada no lugar do aumento automático.`
              : `Ao salvar, a versão do consentimento sobe automaticamente (hoje: ${agenda?.consentVersion}).`}
            {" "}Novos agendamentos registram a nova versão; os já feitos mantêm a versão que o doador aceitou.
          </span>
        </p>
      )}
    </fieldset>
  );
};
