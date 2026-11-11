import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Info, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Service, Unit } from "@/services/adminService";
import {
  BLOOD_TYPES, CAMPAIGN_ACTION_TYPES, CAMPAIGN_ACTION_TYPE_LABEL, CAMPAIGN_AUDIENCE_KINDS, CAMPAIGN_AUDIENCE_LABEL, CAMPAIGN_LIMITS as L,
  CAMPAIGN_LOCATION_TYPES, CAMPAIGN_LOCATION_TYPE_LABEL, type BloodType, type CampaignAudienceKind, type CampaignLocationType,
} from "@/shared/captacaoCampanha";
import { errorCls, formLabelCls, hintCls } from "../fieldStyles";
import { useCepLookup, type CepStatus } from "@/hooks/useCepLookup";
import { addressPartsOf, describeCepFill, fieldId, formatZip, mergeCepAddress, parseInt0, type CampanhaForm } from "./campanhaLogic";
import { CampanhaMapPreview } from "./CampanhaMapPreview";

/** Contrato comum das etapas: estado único no pai; `patch` limpa o erro dos campos alterados. */
export interface CampanhaStepProps {
  form: CampanhaForm;
  errors: Record<string, string>;
  patch: (changes: Partial<CampanhaForm>) => void;
}

type StringKey = { [K in keyof CampanhaForm]: CampanhaForm[K] extends string ? K : never }[keyof CampanhaForm];

const legendCls = "text-base font-black text-slate-800 mb-2";
const areaCls = "rounded-xl border-slate-200 bg-slate-50";
const noteCls = "flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900";
const warnCls = "flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900";

interface AriaProps {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

interface FieldProps {
  path: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  /** Contador "n/máx" ao lado do rótulo. */
  counter?: string;
  children: (aria: AriaProps) => React.ReactNode;
}

/** Rótulo + controle + dica + erro, com os vínculos de acessibilidade (label/aria-describedby/aria-invalid). */
const Field: React.FC<FieldProps> = ({ path, label, error, hint, className = "", counter, children }) => {
  const id = fieldId(path);
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-end justify-between gap-2">
        <Label htmlFor={id} className={formLabelCls}>{label}</Label>
        {counter && <span className="text-[11px] tabular-nums text-slate-600" aria-hidden="true">{counter}</span>}
      </div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && <p id={`${id}-hint`} className={hintCls}>{hint}</p>}
      {error && <p id={`${id}-err`} className={errorCls}>{error}</p>}
    </div>
  );
};

const ZIP_STATUS: Partial<Record<CepStatus, { tone: "ok" | "bad"; text: string }>> = {
  loading: { tone: "ok", text: "Buscando CEP…" },
  invalid: { tone: "bad", text: "Informe os 8 dígitos do CEP." },
  not_found: { tone: "bad", text: "CEP não encontrado. Confira o número ou preencha o endereço manualmente." },
  error: { tone: "bad", text: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente ou tente de novo." },
};

const inputCls = (error?: string) => `h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold ${error ? "border-red-500" : ""}`;

interface TextOpts {
  required?: boolean;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  mono?: boolean;
  list?: string;
  disabled?: boolean;
  onValue?: (v: string) => void;
}

/** Fábrica dos controles de texto/número/área ligados ao formulário. */
function useKit({ form, errors, patch }: CampanhaStepProps) {
  const text = (path: StringKey, label: string, o: TextOpts = {}) => (
    <Field path={path} label={`${label}${o.required ? " *" : ""}`} error={errors[path]} hint={o.hint} className={o.className}>
      {(aria) => (
        <Input {...aria} type={o.type} inputMode={o.inputMode} list={o.list} disabled={o.disabled} value={form[path]} maxLength={o.maxLength} placeholder={o.placeholder}
          aria-required={o.required || undefined} className={`${inputCls(errors[path])} ${o.mono ? "font-mono" : ""}`}
          onChange={(e) => (o.onValue ? o.onValue(e.target.value) : patch({ [path]: e.target.value }))} />
      )}
    </Field>
  );
  /** Inteiro: aceita só dígitos. */
  const integer = (path: StringKey, label: string, o: TextOpts = {}) =>
    text(path, label, { ...o, inputMode: "numeric", onValue: (v) => patch({ [path]: v.replace(/\D/g, "") }) });
  const area = (path: StringKey, label: string, max: number, o: TextOpts & { rows?: number } = {}) => (
    <Field path={path} label={`${label}${o.required ? " *" : ""}`} error={errors[path]} hint={o.hint} className={o.className} counter={`${form[path].length}/${max}`}>
      {(aria) => (
        <Textarea {...aria} value={form[path]} maxLength={max} rows={o.rows ?? 3} placeholder={o.placeholder} className={areaCls}
          onChange={(e) => patch({ [path]: e.target.value })} />
      )}
    </Field>
  );
  return { text, integer, area };
}

// ─── 1. Identificação ───────────────────────────────────────────────────────

interface IdentificationProps extends CampanhaStepProps {
  onName: (name: string) => void;
  onSlug: (slug: string) => void;
  onCode: (code: string) => void;
}

export const IdentificationStep: React.FC<IdentificationProps> = ({ onName, onSlug, onCode, ...base }) => {
  const { form, errors, patch } = base;
  const { text, area } = useKit(base);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className={legendCls}>Identificação</legend>
      {text("name", "Nome da campanha", { required: true, maxLength: L.name.max, placeholder: "Ex.: Mutirão de Verão", className: "md:col-span-2", onValue: onName })}
      {text("slug", "Identificador (slug)", {
        required: true, maxLength: L.slug.max, mono: true, onValue: onSlug,
        hint: "Letras minúsculas, números e hífens. Sugerido a partir do nome; usado para sugerir o endereço das agendas.",
      })}
      {text("campaignCode", "Código da campanha", {
        required: true, maxLength: L.code.max, mono: true, onValue: onCode,
        hint: "Letras maiúsculas, números e hífen (3 a 20). Único por campanha; use nos relatórios e materiais.",
      })}
      <Field path="actionType" label="Tipo de ação *" error={errors.actionType} className="md:col-span-2">
        {(aria) => (
          <Select value={form.actionType} onValueChange={(v) => patch({ actionType: v as CampanhaForm["actionType"] })}>
            <SelectTrigger {...aria} className={`w-full ${inputCls(errors.actionType)}`}>
              <SelectValue placeholder="Selecione o tipo de ação…" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-slate-100 shadow-xl">
              {CAMPAIGN_ACTION_TYPES.map((t) => <SelectItem key={t} value={t}>{CAMPAIGN_ACTION_TYPE_LABEL[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </Field>
      {area("description", "Descrição interna", L.description, { rows: 3, className: "md:col-span-2", hint: "Contexto e objetivo da campanha, para a equipe. O texto exibido ao público fica na etapa Divulgação." })}
    </fieldset>
  );
};

// ─── 2. Período e inscrição ─────────────────────────────────────────────────

const PERIOD_NOTICES = {
  window: "A oferta só existe dentro do período (início a fim, na data local do fuso) E da janela de inscrição abaixo, com a campanha Ativa. Fora disso, ou com a campanha em outro status, as agendas vinculadas saem do ar.",
  notStarted: "Uma campanha Ativa que ainda não começou continua fechada ao público até a data de início: abrir as inscrições antes do início não pré-abre a oferta.",
};

const COMMON_TIMEZONES = [
  "America/Sao_Paulo", "America/Manaus", "America/Belem", "America/Fortaleza", "America/Recife", "America/Bahia",
  "America/Cuiaba", "America/Campo_Grande", "America/Porto_Velho", "America/Rio_Branco", "America/Noronha",
];

interface PeriodProps extends CampanhaStepProps {
  /** Fuso travado (a campanha já tem agendas vinculadas, que usam o mesmo fuso). */
  timezoneLocked?: boolean;
}

export const PeriodStep: React.FC<PeriodProps> = ({ timezoneLocked = false, ...props }) => {
  const { text } = useKit(props);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className={legendCls}>Período e inscrição</legend>
      <div role="note" className={`md:col-span-2 ${warnCls}`}>
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p>{PERIOD_NOTICES.window}</p>
          <p>{PERIOD_NOTICES.notStarted}</p>
        </div>
      </div>
      {text("startsOn", "Início", { required: true, type: "date" })}
      {text("endsOn", "Fim", { required: true, type: "date", hint: "Inclusive: o último dia ainda oferece vagas." })}
      {text("timezone", "Fuso horário", {
        required: true, maxLength: 64, mono: true, list: "campanha-timezones", disabled: timezoneLocked,
        hint: timezoneLocked ? "Travado: a campanha já tem agendas vinculadas, que usam este mesmo fuso." : "Padrão: America/Sao_Paulo. Não poderá ser trocado depois que houver agendas.",
      })}
      <datalist id="campanha-timezones">{COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz} />)}</datalist>
      <p className={`md:col-span-2 ${hintCls}`}>
        A janela de inscrição <strong>bloqueia</strong> de verdade: antes da abertura e depois do fechamento (em instante, no fuso da campanha) as agendas vinculadas ficam fora do ar, mesmo dentro do período.
      </p>
      {text("bookingOpensAt", "Abertura das inscrições", { type: "datetime-local", hint: "Opcional. Hora no fuso da campanha; antes dela a oferta fica fechada. Só vale dentro do período." })}
      {text("bookingClosesAt", "Fechamento das inscrições", { type: "datetime-local", hint: "Opcional. Deve ser posterior à abertura; depois dela a oferta fecha." })}
    </fieldset>
  );
};

// ─── 3. Local ───────────────────────────────────────────────────────────────

interface LocationProps extends CampanhaStepProps {
  units: Unit[];
  services: Service[];
  /** Unidade e serviço travados (a campanha já tem agendas vinculadas, que precisam ser os mesmos). */
  locked?: boolean;
}

export const LocationStep: React.FC<LocationProps> = ({ units, services, locked = false, ...base }) => {
  const { form, errors, patch } = base;
  const { text, area } = useKit(base);
  const cep = useCepLookup();
  const formRef = useRef(form);
  useEffect(() => { formRef.current = form; });
  const [cepMessage, setCepMessage] = useState("");
  const [locateSignal, setLocateSignal] = useState(0);

  const runCep = async (zip: string) => {
    setCepMessage("");
    const result = await cep.search(zip);
    if (result?.status !== "ok") return;
    const { changes, filled } = mergeCepAddress(formRef.current, result.address);
    if (Object.keys(changes).length > 0) patch(changes);
    setCepMessage(describeCepFill(result.address, filled));
    // Foco coerente: só se o usuário ainda está no CEP; vai ao próximo campo que falta (logradouro ou número).
    const active = document.activeElement?.id;
    if (active === fieldId("zip") || active === "campanha-zip-search") {
      const hasStreet = (changes.addressLine ?? formRef.current.addressLine).trim() !== "";
      document.getElementById(fieldId(hasStreet ? "addressNumber" : "addressLine"))?.focus();
    }
    setLocateSignal((n) => n + 1);
  };

  const onZipChange = (value: string) => {
    const zip = formatZip(value);
    patch({ zip });
    if (zip.replace(/\D/g, "").length === 8 && zip !== form.zip) void runCep(zip);
    else {
      cep.reset();
      setCepMessage("");
    }
  };

  const zipStatus = ZIP_STATUS[cep.status] ?? (cep.status === "ok" && cepMessage ? { tone: "ok" as const, text: cepMessage } : null);
  const unitServices = useMemo(
    () => services.filter((s) => s.unit_id === Number(form.unitId) && (s.is_active !== 0 || String(s.id) === form.serviceId)),
    [services, form.unitId, form.serviceId],
  );
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className={legendCls}>Local</legend>
      {locked && (
        <p role="note" className={`md:col-span-2 ${noteCls}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          Unidade e serviço não podem ser trocados porque já existem agendas vinculadas (elas precisam ser os mesmos da campanha). O mesmo vale para o fuso horário.
        </p>
      )}
      <Field path="unitId" label="Unidade *" error={errors.unitId}>
        {(aria) => (
          <Select value={form.unitId} disabled={locked} onValueChange={(v) => patch({
            unitId: v,
            serviceId: services.some((s) => String(s.id) === form.serviceId && s.unit_id === Number(v)) ? form.serviceId : "",
          })}>
            <SelectTrigger {...aria} className={`w-full ${inputCls(errors.unitId)}`}><SelectValue placeholder="Selecione a unidade…" /></SelectTrigger>
            <SelectContent className="rounded-xl border-slate-100 shadow-xl">
              {units.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field path="serviceId" label="Serviço da unidade *" error={errors.serviceId}
        hint={form.unitId && unitServices.length === 0 ? "Esta unidade não tem serviços ativos." : "As agendas geradas pela campanha usam este serviço."}>
        {(aria) => (
          <Select value={form.serviceId} disabled={!form.unitId || locked} onValueChange={(v) => patch({ serviceId: v })}>
            <SelectTrigger {...aria} className={`w-full ${inputCls(errors.serviceId)}`}>
              <SelectValue placeholder={form.unitId ? "Selecione o serviço…" : "Escolha a unidade primeiro"} />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-slate-100 shadow-xl">
              {unitServices.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </Field>

      <div className="md:col-span-2 space-y-1.5">
        <span id={`${fieldId("locationType")}-label`} className="block text-sm font-bold text-slate-700">Tipo de local *</span>
        <RadioGroup aria-labelledby={`${fieldId("locationType")}-label`} value={form.locationType} className="flex flex-wrap gap-4 w-auto"
          onValueChange={(v) => patch({ locationType: v as CampaignLocationType })}>
          {CAMPAIGN_LOCATION_TYPES.map((t) => (
            <span key={t} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
              <RadioGroupItem value={t} id={`${fieldId("locationType")}-${t}`} />
              <Label htmlFor={`${fieldId("locationType")}-${t}`} className="text-sm font-medium text-slate-700">{CAMPAIGN_LOCATION_TYPE_LABEL[t]}</Label>
            </span>
          ))}
        </RadioGroup>
        {errors.locationType && <p className={errorCls}>{errors.locationType}</p>}
      </div>

      <Field path="zip" label="CEP" error={errors.zip} hint="Ao completar os 8 dígitos, logradouro, bairro, cidade e UF são atualizados pelo CEP (número e complemento ficam como estão)."
        className="md:col-span-2">
        {(aria) => (
          <div className="flex gap-2">
            <Input {...aria} aria-describedby={[aria["aria-describedby"], "campanha-zip-status"].filter(Boolean).join(" ")} inputMode="numeric" maxLength={9}
              autoComplete="postal-code" placeholder="00000-000" value={form.zip} className={`${inputCls(errors.zip)} max-w-[12rem]`}
              onChange={(e) => onZipChange(e.target.value)} />
            <Button type="button" variant="outline" id="campanha-zip-search" className="min-h-[44px] rounded-xl font-bold" aria-disabled={cep.status === "loading" || undefined}
              onClick={() => void runCep(form.zip)}>
              {cep.status === "loading" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />} Buscar CEP
            </Button>
          </div>
        )}
      </Field>
      <div id="campanha-zip-status" aria-live="polite" aria-busy={cep.status === "loading" || undefined} className="md:col-span-2 -mt-2 text-sm empty:hidden">
        {zipStatus && <p className={zipStatus.tone === "bad" ? "text-red-700 font-medium" : "text-slate-700"}>{zipStatus.text}</p>}
      </div>
      {text("addressLine", "Logradouro", { maxLength: L.addressLine, className: "md:col-span-2", placeholder: "Rua, avenida, praça…" })}
      {text("addressNumber", "Número", { maxLength: L.addressNumber })}
      {text("addressComplement", "Complemento", { maxLength: L.addressComplement, placeholder: "Bloco, sala, andar…" })}
      {text("district", "Bairro", { maxLength: L.district })}
      {text("city", "Cidade", { maxLength: L.city })}
      {text("state", "UF", { maxLength: 2, mono: true, placeholder: "SP", onValue: (v) => patch({ state: v.replace(/[^a-zA-Z]/g, "").toUpperCase() }) })}
      <CampanhaMapPreview address={addressPartsOf(form)} locateSignal={locateSignal} />
      {area("locationNotes", "Observações do local", L.locationNotes, { rows: 2, className: "md:col-span-2", placeholder: "Ex.: ponto de referência, estacionamento, acesso…" })}
    </fieldset>
  );
};

// ─── 4. Metas ───────────────────────────────────────────────────────────────

export const GoalsStep: React.FC<CampanhaStepProps> = (props) => {
  const { form, errors, patch } = props;
  const { integer } = useKit(props);
  const max = L.goalMax.toLocaleString("pt-BR");
  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <legend className={legendCls}>Metas</legend>
        <p role="note" className={`md:col-span-2 ${noteCls}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          As metas são <strong className="mx-1">somente indicadores</strong>: servem para acompanhar o andamento e nunca bloqueiam agendamentos.
        </p>
        {integer("goalDonors", "Meta de doadores", { required: true, hint: `Comparecimentos esperados. De 1 a ${max}.`, placeholder: "Ex.: 300" })}
        {integer("goalAppointments", "Meta de agendamentos", { hint: "Opcional. Agendados + comparecidos + faltas.", placeholder: "Sem meta" })}
        {integer("goalBags", "Meta de bolsas coletadas", { hint: "Opcional.", placeholder: "Sem meta" })}
        {integer("goalFirstTimePct", "Doadores de primeira vez (%)", { hint: "Opcional. De 0 a 100.", placeholder: "Sem meta" })}
      </fieldset>

      <fieldset aria-describedby="campanha-bloodgoal-note" className="space-y-3 border-t border-slate-100 pt-4">
        <legend className="text-base font-black text-slate-800 mb-1">Meta por tipo sanguíneo (opcional)</legend>
        <p id="campanha-bloodgoal-note" role="note" className={warnCls}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          É uma orientação para a equipe e a divulgação. <strong className="mx-1">Não reserva vagas</strong> nem limita o agendamento por tipo sanguíneo.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {BLOOD_TYPES.map((t) => {
            const path = `goalByBloodType.${t}`;
            return (
              <Field key={t} path={path} label={`Tipo ${t}`} error={errors[path]}>
                {(aria) => (
                  <Input {...aria} inputMode="numeric" value={form.goalByBloodType[t]} placeholder="—" className={inputCls(errors[path])}
                    onChange={(e) => patch({ goalByBloodType: { ...form.goalByBloodType, [t]: e.target.value.replace(/\D/g, "") } })} />
                )}
              </Field>
            );
          })}
        </div>
        <p className={hintCls}>
          Soma informada: {BLOOD_TYPES.reduce((n, t) => n + (parseInt0(form.goalByBloodType[t]) || 0), 0).toLocaleString("pt-BR")} doadores.
          Deixe em branco os tipos sem meta.
        </p>
      </fieldset>
    </div>
  );
};

// ─── 5. Público ─────────────────────────────────────────────────────────────

/** Seleção múltipla dos tipos sanguíneos prioritários (grupo de caixas de seleção). */
const BloodTypePicker: React.FC<{ value: readonly BloodType[]; onChange: (v: BloodType[]) => void; error?: string }> = ({ value, onChange, error }) => {
  const id = fieldId("priorityBloodTypes");
  const cid = (t: BloodType) => `${id}-${t.replace("+", "pos").replace("-", "neg")}`;
  const toggle = (t: BloodType, on: boolean) => onChange(BLOOD_TYPES.filter((x) => (x === t ? on : value.includes(x))));
  return (
    <fieldset id={id} aria-describedby={`${id}-hint`} aria-invalid={error ? true : undefined} className="md:col-span-3 space-y-2">
      <legend className="text-sm font-bold text-slate-700">Tipos sanguíneos prioritários</legend>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
        {BLOOD_TYPES.map((t) => {
          const checked = value.includes(t);
          return (
            <label key={t} htmlFor={cid(t)}
              className={`flex items-center justify-center gap-2 min-h-[44px] rounded-xl border px-2 text-sm font-black cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-blue-600 ${
                checked ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700"}`}>
              <Checkbox id={cid(t)} checked={checked} onCheckedChange={(v) => toggle(t, v === true)} />
              {t}
            </label>
          );
        })}
      </div>
      <p id={`${id}-hint`} className={hintCls}>
        Opcional; selecione quantos quiser. Destaca a prioridade da campanha na divulgação; não restringe quem pode agendar.
      </p>
      {error && <p className={errorCls}>{error}</p>}
    </fieldset>
  );
};

export const AudienceStep: React.FC<CampanhaStepProps> = (props) => {
  const { form, errors, patch } = props;
  const { integer, area } = useKit(props);
  const minAge = parseInt0(form.minAge);
  const needsMinors = minAge !== null && !Number.isNaN(minAge) && minAge < L.adultAge;
  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <legend className={legendCls}>Faixa etária e requisitos</legend>
        {integer("minAge", "Idade mínima", { hint: `De ${L.age.min} a ${L.age.max}. Vazio = sem mínimo próprio.`, placeholder: "Sem mínimo" })}
        {integer("maxAge", "Idade máxima", { hint: `De ${L.age.min} a ${L.age.max}. Vazio = sem limite.`, placeholder: "Sem limite" })}
        {integer("minWeightKg", "Peso mínimo (kg)", { hint: `De 1 a ${L.minWeightKgMax}. Opcional.`, placeholder: "Sem mínimo" })}
        <div className="md:col-span-3 space-y-1.5">
          <div className="flex items-start gap-2 min-h-[44px] pt-1">
            <Checkbox id={fieldId("acceptsMinors")} checked={form.acceptsMinors} aria-describedby={`${fieldId("acceptsMinors")}-hint`}
              aria-invalid={errors.acceptsMinors ? true : undefined} onCheckedChange={(v) => patch({ acceptsMinors: v === true })} />
            <Label htmlFor={fieldId("acceptsMinors")} className="text-sm text-slate-700 font-medium leading-snug">
              Aceita menores de {L.adultAge} anos
            </Label>
          </div>
          <p id={`${fieldId("acceptsMinors")}-hint`} className={hintCls}>
            O doador menor precisa da autorização do responsável.
            {needsMinors && !form.acceptsMinors ? ` Idade mínima abaixo de ${L.adultAge} exige marcar esta opção.` : ""}
          </p>
          {errors.acceptsMinors && <p className={errorCls}>{errors.acceptsMinors}</p>}
        </div>
        <BloodTypePicker value={form.priorityBloodTypes} error={errors.priorityBloodTypes} onChange={(priorityBloodTypes) => patch({ priorityBloodTypes })} />
      </fieldset>

      <fieldset className="space-y-2 border-t border-slate-100 pt-4">
        <legend className="text-base font-black text-slate-800 mb-1">Quem pode participar</legend>
        <RadioGroup aria-label="Público da campanha" value={form.audienceKind} className="grid gap-2"
          onValueChange={(v) => patch({ audienceKind: v as CampaignAudienceKind })}>
          {CAMPAIGN_AUDIENCE_KINDS.map((k) => (
            <div key={k} className="flex items-start gap-3 min-h-[44px] rounded-xl border border-slate-200 bg-white/70 p-3">
              <RadioGroupItem value={k} id={`${fieldId("audienceKind")}-${k}`} className="mt-0.5" />
              <Label htmlFor={`${fieldId("audienceKind")}-${k}`} className="flex flex-col gap-0.5 text-sm font-bold text-slate-800">
                {CAMPAIGN_AUDIENCE_LABEL[k]}
                <span className="font-medium text-slate-600">
                  {k === "ABERTO" ? "Qualquer pessoa elegível pode agendar." : "Exige informar o parceiro na etapa Coordenação e parceiros."}
                </span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        {errors.audienceKind && <p className={errorCls}>{errors.audienceKind}</p>}
      </fieldset>

      <div className="border-t border-slate-100 pt-4">
        {area("preDonationGuidance", "Orientações pré-doação", L.preDonationGuidance, {
          rows: 4, placeholder: "Ex.: alimente-se bem, hidrate-se, leve documento com foto…",
          hint: "Orientações gerais para o doador. As instruções enviadas por e-mail seguem na própria agenda.",
        })}
      </div>
    </div>
  );
};

// ─── 6. Coordenação e parceiros ─────────────────────────────────────────────

export const CoordinationStep: React.FC<CampanhaStepProps> = (props) => {
  const { form } = props;
  const { text, integer } = useKit(props);
  const closed = form.audienceKind === "FECHADO_PARCEIRO";
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className={legendCls}>Coordenação e parceiros</legend>
      {text("coordinatorName", "Coordenador(a)", { required: true, maxLength: L.coordinatorName.max, className: "md:col-span-2" })}
      {text("coordinatorEmail", "E-mail do coordenador", { type: "email", maxLength: L.email, hint: "Opcional. Contato interno, não é exibido ao público." })}
      {text("coordinatorPhone", "Telefone do coordenador", { type: "tel", maxLength: L.phone, placeholder: "(11) 91234-5678", hint: "Opcional." })}
      {integer("responsibleUserId", "ID do usuário responsável", { hint: "Opcional. ID do usuário do sistema que responde pela campanha." })}
      <div aria-hidden="true" className="hidden md:block" />
      {text("partnerName", "Parceiro", {
        required: closed, maxLength: L.partnerName,
        hint: closed ? "Obrigatório: o público é fechado para este parceiro." : "Opcional. Empresa, escola, igreja ou órgão parceiro.",
      })}
      {text("partnerLogoUrl", "Logo do parceiro (URL https)", { type: "url", maxLength: L.url, placeholder: "https://…", hint: "Opcional. Somente endereços https." })}
    </fieldset>
  );
};

// ─── 7. Divulgação ──────────────────────────────────────────────────────────

export const PromotionStep: React.FC<CampanhaStepProps> = (props) => {
  const { text, area } = useKit(props);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <legend className={legendCls}>Divulgação</legend>
      <div className="md:col-span-3">
        {area("publicText", "Texto público", L.publicText, {
          rows: 5, placeholder: "Ex.: Venha doar sangue e salve até 4 vidas…",
          hint: "Aparece na página de agendamento das agendas vinculadas, junto do nome e do período da campanha. Não inclua dados internos nem pessoais.",
        })}
      </div>
      {text("utmSource", "UTM source", { maxLength: L.utm, mono: true, placeholder: "instagram" })}
      {text("utmMedium", "UTM medium", { maxLength: L.utm, mono: true, placeholder: "social" })}
      {text("utmCampaign", "UTM campaign", { maxLength: L.utm, mono: true, placeholder: "mutirao-verao" })}
      <p className={`md:col-span-3 ${hintCls}`}>Parâmetros UTM para rastrear a origem dos acessos. Opcionais.</p>
      <div className="md:col-span-3">
        {area("materialUrls", "Materiais de divulgação (um link https por linha)", L.url * L.materialUrlsMax, {
          rows: 4, placeholder: "https://exemplo.org/cartaz.pdf", hint: `Opcional. Até ${L.materialUrlsMax} links.`,
        })}
      </div>
    </fieldset>
  );
};

// ─── 8. Orçamento e notas ───────────────────────────────────────────────────

export const BudgetStep: React.FC<CampanhaStepProps> = (props) => {
  const { text, area } = useKit(props);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <legend className={legendCls}>Orçamento e notas internas</legend>
      <p role="note" className={`md:col-span-2 ${noteCls}`}>
        <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        Informações internas: nunca aparecem para o público.
      </p>
      {text("budgetPlanned", "Orçamento previsto (R$)", { inputMode: "decimal", placeholder: "0,00", hint: "Opcional. Até 2 casas decimais." })}
      {text("budgetActual", "Orçamento realizado (R$)", { inputMode: "decimal", placeholder: "0,00", hint: "Opcional. Pode ser preenchido depois." })}
      <div className="md:col-span-2">{area("internalNotes", "Notas internas", L.internalNotes, { rows: 4 })}</div>
    </fieldset>
  );
};
