import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, History, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import {
  AGENDA_STATUS_LABEL, AGENDA_STATUSES, CONFIGURABLE_DONOR_FIELDS, DONOR_FIELD_LABEL, LIMITS, SLUG_RE,
  allowsMinors, consentTextErrors, effectiveAgeRange, hasAgePolicy, privacyNoticeError,
  type AgePolicy, type Agenda, type AgendaInput, type AgendaStatus, type ConfigurableDonorField, type FieldMode,
} from "@/shared/captacao";
import { apiFields, errorMessage, isPositiveInt, slugify, toIntOrNull } from "./captacaoLogic";
import { errorCls, formLabelCls, hintCls } from "./fieldStyles";

type FieldChoice = FieldMode | "OFF";

interface FormState {
  name: string;
  slug: string;
  description: string;
  unitId: string;
  serviceId: string;
  status: AgendaStatus;
  timezone: string;
  slotIntervalMinutes: string;
  slotCapacity: string;
  dailyCapacity: string;
  minAdvanceMinutes: string;
  maxAdvanceDays: string;
  instructions: string;
  privacyNotice: string;
  consentVersion: string;
  requiredFields: Record<ConfigurableDonorField, FieldChoice>;
  minAge: string;
  maxAge: string;
  acceptsMinors: boolean;
  healthConsentText: string;
  guardianConsentText: string;
}

/** Textos sob a mesma `consentVersion`: mudar qualquer um faz o back subir a versão sozinho. */
const CONSENT_TEXTS = [
  ["privacyNotice", "aviso de privacidade"],
  ["healthConsentText", "consentimento de dados de saúde"],
  ["guardianConsentText", "autorização do responsável"],
] as const;

const agePolicyOf = (f: FormState): AgePolicy => ({
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
});

const isAge = (v: number | null) => v === null || (Number.isInteger(v) && v >= LIMITS.age.min && v <= LIMITS.age.max);

const fieldChoice = (a: Agenda | null, field: ConfigurableDonorField, createDefault: FieldChoice): FieldChoice => {
  if (!a) return createDefault;
  const mode = a.requiredFields?.[field];
  return mode === "REQUIRED" || mode === "OPTIONAL" ? mode : "OFF";
};

const toForm = (a: Agenda | null, defaultUnitId?: number): FormState => ({
  name: a?.name ?? "",
  slug: a?.slug ?? "",
  description: a?.description ?? "",
  unitId: a ? String(a.unitId) : defaultUnitId ? String(defaultUnitId) : "",
  serviceId: a ? String(a.serviceId) : "",
  status: a?.status ?? "DRAFT",
  timezone: a?.timezone ?? "America/Sao_Paulo",
  slotIntervalMinutes: String(a?.slotIntervalMinutes ?? 15),
  slotCapacity: String(a?.slotCapacity ?? 1),
  dailyCapacity: a?.dailyCapacity != null ? String(a.dailyCapacity) : "",
  minAdvanceMinutes: String(a?.minAdvanceMinutes ?? 60),
  maxAdvanceDays: String(a?.maxAdvanceDays ?? 30),
  instructions: a?.instructions ?? "",
  privacyNotice: a?.privacyNotice ?? "",
  consentVersion: a?.consentVersion ?? "1",
  // Em agenda existente, campo ausente = não pedido; numa nova, sugere só o telefone.
  requiredFields: {
    phone: fieldChoice(a, "phone", "REQUIRED"),
    cpf: fieldChoice(a, "cpf", "OFF"),
    birthDate: fieldChoice(a, "birthDate", "OFF"),
  },
  minAge: a?.minAge != null ? String(a.minAge) : "",
  maxAge: a?.maxAge != null ? String(a.maxAge) : "",
  acceptsMinors: a?.acceptsMinors ?? false,
  healthConsentText: a?.healthConsentText ?? "",
  guardianConsentText: a?.guardianConsentText ?? "",
});

/** Validação local (espelha o zod do back nos pontos que o usuário mais erra). Chaves = caminhos do back. */
function validateAgendaForm(f: FormState, publishedQuestionnaireId: number | null): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = "Informe o nome (mín. 2 caracteres)";
  if (f.slug.length < 2 || !SLUG_RE.test(f.slug)) e.slug = "Use letras minúsculas, números e hífens";
  if (!f.unitId) e.unitId = "Selecione a unidade";
  if (!f.serviceId) e.serviceId = "Selecione o serviço";
  const interval = toIntOrNull(f.slotIntervalMinutes);
  if (interval === null || !Number.isInteger(interval) || interval < LIMITS.slotIntervalMinutes.min || interval > LIMITS.slotIntervalMinutes.max) {
    e.slotIntervalMinutes = `Entre ${LIMITS.slotIntervalMinutes.min} e ${LIMITS.slotIntervalMinutes.max} minutos`;
  }
  if (!isPositiveInt(toIntOrNull(f.slotCapacity))) e.slotCapacity = "Inteiro maior ou igual a 1";
  const daily = toIntOrNull(f.dailyCapacity);
  if (daily !== null && !isPositiveInt(daily)) e.dailyCapacity = "Inteiro maior ou igual a 1 (ou vazio)";
  const minAdv = toIntOrNull(f.minAdvanceMinutes);
  if (minAdv === null || !Number.isInteger(minAdv) || minAdv < 0 || minAdv > LIMITS.minAdvanceMinutesMax) e.minAdvanceMinutes = "Entre 0 e 86400 minutos";
  const maxAdv = toIntOrNull(f.maxAdvanceDays);
  if (maxAdv === null || !Number.isInteger(maxAdv) || maxAdv < LIMITS.maxAdvanceDays.min || maxAdv > LIMITS.maxAdvanceDays.max) {
    e.maxAdvanceDays = `Entre ${LIMITS.maxAdvanceDays.min} e ${LIMITS.maxAdvanceDays.max} dias`;
  }
  if (!f.timezone.trim()) e.timezone = "Informe o fuso horário";
  if (!f.consentVersion.trim()) e.consentVersion = "Informe a versão do consentimento";
  const policy = agePolicyOf(f);
  const ageMsg = `Entre ${LIMITS.age.min} e ${LIMITS.age.max} anos (ou vazio)`;
  if (!isAge(policy.minAge)) e.minAge = ageMsg;
  if (!isAge(policy.maxAge)) e.maxAge = ageMsg;
  else if (isAge(policy.minAge) && policy.minAge !== null && policy.maxAge !== null && policy.minAge > policy.maxAge) {
    e.maxAge = "Idade mínima deve ser menor ou igual à máxima";
  }
  // Estado final exigido pelo back para ACTIVE (mesmas chaves/mensagens).
  const notice = privacyNoticeError(f.status, f.privacyNotice);
  if (notice) e.privacyNotice = notice;
  Object.assign(e, consentTextErrors({
    status: f.status,
    publishedQuestionnaireId,
    healthConsentText: f.healthConsentText,
    guardianConsentText: f.guardianConsentText,
    ...policy,
  }));
  return e;
}

const toPayload = (f: FormState): AgendaInput => ({
  name: f.name.trim(),
  slug: f.slug,
  description: f.description.trim() || null,
  unitId: Number(f.unitId),
  serviceId: Number(f.serviceId),
  status: f.status,
  timezone: f.timezone.trim(),
  slotIntervalMinutes: Number(f.slotIntervalMinutes),
  slotCapacity: Number(f.slotCapacity),
  dailyCapacity: toIntOrNull(f.dailyCapacity),
  minAdvanceMinutes: Number(f.minAdvanceMinutes),
  maxAdvanceDays: Number(f.maxAdvanceDays),
  instructions: f.instructions.trim() || null,
  privacyNotice: f.privacyNotice.trim() || null,
  consentVersion: f.consentVersion.trim(),
  requiredFields: Object.fromEntries(
    CONFIGURABLE_DONOR_FIELDS.map((k) => [k, effectiveChoice(f, k)] as const).filter(([, v]) => v !== "OFF"),
  ) as AgendaInput["requiredFields"],
  minAge: toIntOrNull(f.minAge),
  maxAge: toIntOrNull(f.maxAge),
  acceptsMinors: f.acceptsMinors,
  healthConsentText: f.healthConsentText.trim() || null,
  guardianConsentText: f.guardianConsentText.trim() || null,
});

/** Com política de idade o back grava a data de nascimento como REQUIRED; o form mostra e envia o mesmo. */
const effectiveChoice = (f: FormState, field: ConfigurableDonorField): FieldChoice =>
  field === "birthDate" && hasAgePolicy(agePolicyOf(f)) ? "REQUIRED" : f.requiredFields[field];

/** Resumo legível da faixa etária que o back aplicará. */
function ageSummary(p: AgePolicy): string {
  if (!hasAgePolicy(p)) return "Sem checagem de idade.";
  const { min, max } = effectiveAgeRange(p);
  const range = max == null ? `${min} anos ou mais` : `de ${min} a ${max} anos`;
  const notes: string[] = [];
  if (!allowsMinors(p) && p.minAge == null) notes.push(`Sem aceitar menores, o mínimo é ${LIMITS.adultAge}.`);
  if (!p.acceptsMinors && p.minAge != null && p.minAge < LIMITS.adultAge) {
    notes.push(`Idade mínima abaixo de ${LIMITS.adultAge} já faz a agenda aceitar menores (com autorização do responsável).`);
  }
  return [`Faixa aplicada: ${range}, contada no dia do horário.`, ...notes].join(" ");
}

/** Campos do formulário, na ordem visual (para focar o primeiro com erro). */
const FIELD_ORDER = [
  "name", "slug", "unitId", "serviceId", "status", "description", "slotIntervalMinutes", "slotCapacity", "dailyCapacity",
  "minAdvanceMinutes", "maxAdvanceDays", "timezone", "minAge", "maxAge", "acceptsMinors",
  "requiredFields.phone", "requiredFields.cpf", "requiredFields.birthDate",
  "instructions", "privacyNotice", "healthConsentText", "guardianConsentText", "consentVersion",
];
const fieldId = (path: string) => `agenda-${path.replace(/\./g, "-")}`;

interface AgendaFormDialogProps {
  open: boolean;
  agenda: Agenda | null;
  units: Unit[];
  services: Service[];
  defaultUnitId?: number;
  onClose: () => void;
  onSaved: (agenda: Agenda, created: boolean) => void;
}

export const AgendaFormDialog: React.FC<AgendaFormDialogProps> = ({ open, agenda, units, services, defaultUnitId, onClose, onSaved }) => {
  const [form, setForm] = useState<FormState>(() => toForm(agenda, defaultUnitId));
  const [slugTouched, setSlugTouched] = useState(!!agenda);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reinicia ao abrir (criar ou editar outra agenda).
  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(toForm(agenda, defaultUnitId));
    setSlugTouched(!!agenda);
    setErrors({});
    setGeneralError(null);
  }, [open, agenda, defaultUnitId]);

  const unitServices = useMemo(
    () => services.filter((s) => s.unit_id === Number(form.unitId) && (s.is_active !== 0 || String(s.id) === form.serviceId)),
    [services, form.unitId, form.serviceId],
  );

  const policy = agePolicyOf(form);
  const birthDateLocked = hasAgePolicy(policy);
  const minors = allowsMinors(policy);
  const isActive = form.status === "ACTIVE";
  const healthRequired = isActive && agenda?.publishedQuestionnaireId != null;
  const guardianRequired = isActive && minors;
  const noticeLength = form.privacyNotice.trim().length;
  /** Textos de consentimento alterados nesta edição (o back sobe a versão se o admin não a trocar). */
  const changedTexts = agenda
    ? CONSENT_TEXTS.filter(([k]) => (form[k].trim() || null) !== (agenda[k] ?? null)).map(([, label]) => label)
    : [];
  const versionEdited = !!agenda && form.consentVersion.trim() !== agenda.consentVersion;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key as string]) setErrors(({ [key as string]: _drop, ...rest }) => rest);
  };

  const showErrors = (errs: Record<string, string>) => {
    setErrors(errs);
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) setTimeout(() => document.getElementById(fieldId(first))?.focus(), 0);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    const local = validateAgendaForm(form, agenda?.publishedQuestionnaireId ?? null);
    if (Object.keys(local).length > 0) {
      showErrors(local);
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(form);
      const saved = agenda ? await captacaoService.updateAgenda(agenda.id, payload) : await captacaoService.createAgenda(payload);
      onSaved(saved, !agenda);
    } catch (err) {
      const fields = apiFields(err);
      const known = Object.fromEntries(Object.entries(fields).filter(([k]) => FIELD_ORDER.includes(k)));
      const unknown = Object.entries(fields).filter(([k]) => !FIELD_ORDER.includes(k)).map(([, v]) => v);
      showErrors(known);
      setGeneralError(unknown.length ? unknown.join(" ") : Object.keys(known).length ? "Revise os campos destacados." : errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const errProps = (path: string, hint?: boolean) => ({
    id: fieldId(path),
    "aria-invalid": !!errors[path] || undefined,
    "aria-describedby": [hint ? `${fieldId(path)}-hint` : "", errors[path] ? `${fieldId(path)}-err` : ""].filter(Boolean).join(" ") || undefined,
  });
  const renderErr = (path: string) => (errors[path] ? <p id={`${fieldId(path)}-err`} className={errorCls}>{errors[path]}</p> : null);
  const inputCls = (path: string) => `h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold ${errors[path] ? "border-red-500" : ""}`;

  const numberField = (path: keyof FormState, label: string, hint?: string, placeholder?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId(path)} className={formLabelCls}>{label}</Label>
      <Input {...errProps(path, !!hint)} inputMode="numeric" value={form[path] as string} placeholder={placeholder} className={inputCls(path)}
        onChange={(e) => set(path, e.target.value.replace(/\D/g, "") as never)} />
      {hint && <p id={`${fieldId(path)}-hint`} className={hintCls}>{hint}</p>}
      {renderErr(path)}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-3xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-4 custom-scrollbar">
        <DialogHeader>
          <DialogTitle className="font-black text-slate-800">{agenda ? "Editar agenda" : "Nova agenda de captação"}</DialogTitle>
          <DialogDescription>Dados gerais, capacidade, antecedência, faixa etária, o que o doador precisa informar e os textos de consentimento.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="space-y-5">
          {generalError && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
            </p>
          )}

          <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <legend className="text-sm font-black text-slate-800 mb-2">Dados gerais</legend>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId("name")} className={formLabelCls}>Nome *</Label>
              <Input {...errProps("name")} value={form.name} maxLength={120} className={inputCls("name")} placeholder="Ex.: Doação de sangue — Hemocentro"
                onChange={(e) => {
                  const name = e.target.value;
                  setForm((f) => ({ ...f, name, ...(slugTouched ? {} : { slug: slugify(name) }) }));
                  setErrors(({ name: _n, ...rest }) => (slugTouched ? rest : (({ slug: _s, ...r }) => r)(rest)));
                }} />
              {renderErr("name")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId("slug")} className={formLabelCls}>Endereço público (slug) *</Label>
              <Input {...errProps("slug", true)} value={form.slug} maxLength={80} className={`${inputCls("slug")} font-mono`}
                onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase()); }} />
              <p id={`${fieldId("slug")}-hint`} className={hintCls}>Usado pelo site: /agendas/{form.slug || "…"}. Mudar quebra links já divulgados.</p>
              {renderErr("slug")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId("unitId")} className={formLabelCls}>Unidade *</Label>
              <Select value={form.unitId} onValueChange={(v) => {
                setForm((f) => ({ ...f, unitId: v, serviceId: services.some((s) => String(s.id) === f.serviceId && s.unit_id === Number(v)) ? f.serviceId : "" }));
                setErrors(({ unitId: _u, ...rest }) => rest);
              }}>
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
              <Select value={form.serviceId} onValueChange={(v) => set("serviceId", v)} disabled={!form.unitId}>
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
              <Label htmlFor={fieldId("status")} className={formLabelCls}>Situação</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as AgendaStatus)}>
                <SelectTrigger {...errProps("status", true)} className={`w-full ${inputCls("status")}`}><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl border-slate-100 shadow-xl">
                  {AGENDA_STATUSES.map((s) => <SelectItem key={s} value={s}>{AGENDA_STATUS_LABEL[s]}</SelectItem>)}
                </SelectContent>
              </Select>
              <p id={`${fieldId("status")}-hint`} className={hintCls}>Só agendas ativas aparecem no site.</p>
              {renderErr("status")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId("timezone")} className={formLabelCls}>Fuso horário *</Label>
              <Input {...errProps("timezone")} value={form.timezone} maxLength={64} className={`${inputCls("timezone")} font-mono`}
                onChange={(e) => set("timezone", e.target.value)} />
              {renderErr("timezone")}
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={fieldId("description")} className={formLabelCls}>Descrição</Label>
              <Textarea {...errProps("description")} value={form.description} maxLength={2000} rows={2} className="rounded-xl border-slate-200 bg-slate-50"
                onChange={(e) => set("description", e.target.value)} />
              {renderErr("description")}
            </div>
          </fieldset>

          <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            <legend className="text-sm font-black text-slate-800 mb-2">Capacidade e antecedência</legend>
            {numberField("slotIntervalMinutes", "Intervalo entre horários (min) *", "Ex.: 15 gera 08:00, 08:15, 08:30…")}
            {numberField("slotCapacity", "Vagas por horário *")}
            {numberField("dailyCapacity", "Vagas por dia", "Vazio = sem limite diário.", "Sem limite")}
            {numberField("minAdvanceMinutes", "Antecedência mínima (min) *", "Ex.: 120 = agendar até 2 h antes.")}
            {numberField("maxAdvanceDays", "Antecedência máxima (dias) *", `De ${LIMITS.maxAdvanceDays.min} a ${LIMITS.maxAdvanceDays.max}.`)}
          </fieldset>

          <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            <legend className="text-sm font-black text-slate-800 mb-2">Idade e menores</legend>
            {numberField("minAge", "Idade mínima", `De ${LIMITS.age.min} a ${LIMITS.age.max}. Vazio = sem mínimo próprio.`, "Sem mínimo")}
            {numberField("maxAge", "Idade máxima", `De ${LIMITS.age.min} a ${LIMITS.age.max}. Vazio = sem limite.`, "Sem limite")}
            <div className="space-y-1.5">
              <span className={`block ${formLabelCls}`} aria-hidden="true">Menores de {LIMITS.adultAge}</span>
              <div className="flex items-start gap-2 min-h-[44px] pt-2">
                <Checkbox id={fieldId("acceptsMinors")} checked={form.acceptsMinors} aria-describedby={`${fieldId("acceptsMinors")}-hint`}
                  onCheckedChange={(v) => set("acceptsMinors", v === true)} />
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
            <legend className="text-sm font-black text-slate-800 mb-1">Dados pedidos ao doador</legend>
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
                    onValueChange={(v) => setForm((f) => ({ ...f, requiredFields: { ...f.requiredFields, [field]: v as FieldChoice } }))}>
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

          <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
            <legend className="text-sm font-black text-slate-800 mb-2">Textos ao doador</legend>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={fieldId("instructions")} className={formLabelCls}>Instruções (vão no e-mail de confirmação)</Label>
              <Textarea {...errProps("instructions")} value={form.instructions} maxLength={5000} rows={4} className="rounded-xl border-slate-200 bg-slate-50"
                placeholder="Ex.: traga documento com foto, alimente-se antes…" onChange={(e) => set("instructions", e.target.value)} />
              {renderErr("instructions")}
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={fieldId("privacyNotice")} className={formLabelCls}>Aviso de privacidade{isActive ? " *" : ""}</Label>
              <Textarea {...errProps("privacyNotice", true)} value={form.privacyNotice} maxLength={10000} rows={4} className="rounded-xl border-slate-200 bg-slate-50"
                onChange={(e) => set("privacyNotice", e.target.value)} />
              <p id={`${fieldId("privacyNotice")}-hint`} className={hintCls}>
                O doador precisa aceitar este texto. Para ativar a agenda: ao menos {LIMITS.privacyNoticeMin} caracteres
                {" "}({noticeLength < LIMITS.privacyNoticeMin ? `${noticeLength}/${LIMITS.privacyNoticeMin}` : `${noticeLength} caracteres, ok`}).
              </p>
              {renderErr("privacyNotice")}
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={fieldId("healthConsentText")} className={formLabelCls}>Consentimento de dados de saúde{healthRequired ? " *" : ""}</Label>
              <Textarea {...errProps("healthConsentText", true)} value={form.healthConsentText} maxLength={LIMITS.consentTextMax} rows={3}
                className="rounded-xl border-slate-200 bg-slate-50" onChange={(e) => set("healthConsentText", e.target.value)} />
              <p id={`${fieldId("healthConsentText")}-hint`} className={hintCls}>
                Aceite específico exibido com o questionário de triagem (dado sensível). Obrigatório para ativar uma agenda com questionário publicado
                e para publicar questionário numa agenda ativa.
              </p>
              {renderErr("healthConsentText")}
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor={fieldId("guardianConsentText")} className={formLabelCls}>Autorização do responsável{guardianRequired ? " *" : ""}</Label>
              <Textarea {...errProps("guardianConsentText", true)} value={form.guardianConsentText} maxLength={LIMITS.consentTextMax} rows={3}
                className="rounded-xl border-slate-200 bg-slate-50" onChange={(e) => set("guardianConsentText", e.target.value)} />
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
                onChange={(e) => set("consentVersion", e.target.value)} />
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

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={saving} className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black">
              {saving ? "Salvando…" : agenda ? "Salvar alterações" : "Criar agenda"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
