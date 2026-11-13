import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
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
import { CONFIGURABLE_DONOR_FIELDS, hasAgePolicy, type ConfigurableDonorField } from "@/shared/captacao";
import { BIRTH_DATE_LOCK_TEXT, type FieldChoice } from "../captacaoLogic";
import { errorCls, hintCls } from "../fieldStyles";
import { DonorFieldsFieldset } from "../wizard/DonorFieldsFieldset";
import { AddressFields } from "../AddressFields";
import { FormField, inputCls, type FieldAria } from "../FormField";
import { timezoneOptionsFor } from "../timezones";
import { ParceiroPicker } from "../parceiro/ParceiroPicker";
import {
  addressPartsOf, audienceKindPatch, campanhaAgePolicy, clearPartnerPatch, currentInheritedAddress, effectiveRequiredChoice, fieldId, inheritableAddress, locationTypePatch, parseInt0, partnerAddressOffer,
  selectPartnerPatch, unitPatch, withInheritedAddress, type CampanhaForm,
} from "./campanhaLogic";
import { bloodGoalsExceedDonors, bloodGoalsSum, FIRST_TIME_PCT_SUGGESTION } from "./campanhaGoals";
import { CampanhaMapPreview } from "./CampanhaMapPreview";
import { DateTimeField } from "./DateTimeField";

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

interface FieldProps {
  path: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  /** Contador "n/máx" ao lado do rótulo. */
  counter?: string;
  children: (aria: FieldAria) => React.ReactNode;
}

/** Campo do formulário da campanha: o id do controle vem do caminho do campo (`fieldId`). */
const Field: React.FC<FieldProps> = ({ path, ...props }) => <FormField id={fieldId(path)} {...props} />;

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

interface PeriodProps extends CampanhaStepProps {
  /** Fuso travado (a campanha já tem agendas vinculadas, que usam o mesmo fuso). */
  timezoneLocked?: boolean;
}

const subLegendCls = "text-sm font-black text-slate-700 mb-1";

export const PeriodStep: React.FC<PeriodProps> = ({ timezoneLocked = false, ...props }) => {
  const { form, errors, patch } = props;
  return (
    <fieldset className="space-y-5">
      <legend className={legendCls}>Período e inscrição</legend>
      <div role="note" className={warnCls}>
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p>{PERIOD_NOTICES.window}</p>
          <p>{PERIOD_NOTICES.notStarted}</p>
        </div>
      </div>
      <Field path="timezone" label="Fuso horário *" error={errors.timezone} className="md:max-w-md"
        hint={timezoneLocked ? "Travado: a campanha já tem agendas vinculadas, que usam este mesmo fuso." : "Padrão: Brasília. Não poderá ser trocado depois que houver agendas."}>
        {(aria) => (
          <Select value={form.timezone} disabled={timezoneLocked} onValueChange={(v) => patch({ timezone: v })}>
            <SelectTrigger {...aria} className={`w-full ${inputCls(errors.timezone)}`}>
              <SelectValue placeholder="Selecione o fuso horário…" />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-slate-100 shadow-xl">
              {timezoneOptionsFor(form.timezone).map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </Field>

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <legend className={subLegendCls}>Período da campanha</legend>
        <DateTimeField id={fieldId("startsOn")} label="Início" required value={form.startsOn} fixedTime="00:00" error={errors.startsOn}
          hint="Começa às 00:00 do primeiro dia, no fuso da campanha." onChange={(startsOn) => patch({ startsOn })} />
        <DateTimeField id={fieldId("endsOn")} label="Fim" required value={form.endsOn} fixedTime="23:59" error={errors.endsOn}
          hint="Inclusive: vai até 23:59 do último dia, que ainda oferece vagas." onChange={(endsOn) => patch({ endsOn })} />
      </fieldset>

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <legend className={subLegendCls}>Período das inscrições</legend>
        <p className={`md:col-span-2 ${hintCls}`}>
          A janela de inscrição <strong>bloqueia</strong> de verdade: antes da abertura e depois do fechamento (em instante, no fuso da campanha) as agendas vinculadas ficam fora do ar, mesmo dentro do período.
        </p>
        <DateTimeField id={fieldId("bookingOpensAt")} label="Abertura das inscrições" value={form.bookingOpensAt} error={errors.bookingOpensAt}
          hint="Opcional. Hora no fuso da campanha; antes dela a oferta fica fechada. Só vale dentro do período." onChange={(bookingOpensAt) => patch({ bookingOpensAt })} />
        <DateTimeField id={fieldId("bookingClosesAt")} label="Fechamento das inscrições" value={form.bookingClosesAt} error={errors.bookingClosesAt}
          hint="Opcional. Deve ser posterior à abertura; depois dela a oferta fecha." onChange={(bookingClosesAt) => patch({ bookingClosesAt })} />
      </fieldset>
    </fieldset>
  );
};

// ─── 3. Local ───────────────────────────────────────────────────────────────

interface LocationProps extends CampanhaStepProps {
  units: Unit[];
  services: Service[];
  /** Unidade e serviço travados (a campanha já tem agendas vinculadas, que precisam ser os mesmos). */
  locked?: boolean;
  /** Ao abrir a etapa com endereço vazio, já herda o da unidade fixa (assistente de nova campanha). */
  inheritOnMount?: boolean;
}

export const LocationStep: React.FC<LocationProps> = ({ units, services, locked = false, inheritOnMount = false, ...base }) => {
  const { form, errors, patch } = base;
  const { area } = useKit(base);
  const [locateSignal, setLocateSignal] = useState(0);
  const offer = partnerAddressOffer(form);
  const inherited = currentInheritedAddress(form, units);
  // Só mostra a origem se ela ainda vale para o tipo de local atual.
  const inheritedNow = inherited && inheritableAddress(form, units)?.kind === inherited.kind ? inherited : null;

  useEffect(() => {
    if (!inheritOnMount) return;
    const changes = withInheritedAddress(form, {}, units);
    if (Object.keys(changes).length > 0) patch(changes);
    // Só na abertura da etapa: depois disso a herança acontece ao escolher unidade/parceiro/tipo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          <Select value={form.unitId} disabled={locked} onValueChange={(v) => patch(unitPatch(form, v, services, units))}>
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
          onValueChange={(v) => patch(locationTypePatch(form, v as CampaignLocationType, units))}>
          {CAMPAIGN_LOCATION_TYPES.map((t) => (
            <span key={t} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
              <RadioGroupItem value={t} id={`${fieldId("locationType")}-${t}`} />
              <Label htmlFor={`${fieldId("locationType")}-${t}`} className="text-sm font-medium text-slate-700">{CAMPAIGN_LOCATION_TYPE_LABEL[t]}</Label>
            </span>
          ))}
        </RadioGroup>
        {errors.locationType && <p className={errorCls}>{errors.locationType}</p>}
      </div>

      {form.locationType === "PARCEIRO" && (
        <div className="md:col-span-2 space-y-2">
          <ParceiroPicker id={fieldId("partnerId")} label="Parceiro *" value={form.partner} error={errors.partnerId}
            hint="Quem recebe a coleta. Escolha um parceiro cadastrado ou cadastre um novo aqui mesmo: o endereço dele pré-preenche o local."
            onSelect={(p) => patch(selectPartnerPatch(form, p, units))} onClear={() => patch(clearPartnerPatch(form, units))} />
          {offer && (
            <div role="note" className={warnCls}>
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-2">
                <p>O endereço abaixo é diferente do endereço cadastrado do parceiro. Os dados digitados não foram alterados.</p>
                <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" onClick={() => patch(offer)}>
                  Usar endereço do parceiro
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {inheritedNow && (
        <p role="note" className={`md:col-span-2 ${noteCls}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {inheritedNow.kind === "partner"
            ? `Endereço herdado do parceiro ${inheritedNow.name}.`
            : `Endereço herdado da unidade ${inheritedNow.name} (edite se necessário).`}
        </p>
      )}
      <AddressFields values={form} errors={errors} patch={patch} idPrefix="campanha" limits={L} onCepApplied={() => setLocateSignal((n) => n + 1)} />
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
  const exceeds = bloodGoalsExceedDonors(form);
  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <legend className={legendCls}>Metas</legend>
        <p role="note" className={`md:col-span-2 ${noteCls}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          As metas são <strong className="mx-1">somente indicadores</strong>: servem para acompanhar o andamento e nunca bloqueiam agendamentos.
        </p>
        {integer("goalDonors", "Meta de doadores", { required: true, hint: `Comparecimentos esperados. De 1 a ${max}.`, placeholder: "Ex.: 300" })}
        <div className="space-y-2">
          {integer("goalFirstTimePct", "Doadores de primeira vez (%)", { hint: "Opcional. De 0 a 100.", placeholder: "Sem meta" })}
          {form.goalFirstTimePct.trim() === "" && (
            <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" onClick={() => {
              patch({ goalFirstTimePct: String(FIRST_TIME_PCT_SUGGESTION) });
              // O botão some ao preencher: devolve o foco ao campo para não perdê-lo (teclado/leitor de tela).
              document.getElementById(fieldId("goalFirstTimePct"))?.focus();
            }}>
              Aplicar sugestão ({FIRST_TIME_PCT_SUGGESTION}%)
            </Button>
          )}
        </div>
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
          Soma informada: {bloodGoalsSum(form).toLocaleString("pt-BR")} doadores.
          Deixe em branco os tipos sem meta.
        </p>
        {exceeds && (
          <p role="note" className={warnCls}>
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            A soma das metas por tipo ({exceeds.sum.toLocaleString("pt-BR")}) é maior que a meta de doadores ({exceeds.goal.toLocaleString("pt-BR")}). Confira os valores; o aviso não impede salvar.
          </p>
        )}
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
          onValueChange={(v) => patch(audienceKindPatch(form, v as CampaignAudienceKind))}>
          {CAMPAIGN_AUDIENCE_KINDS.map((k) => (
            <div key={k} className="flex items-start gap-3 min-h-[44px] rounded-xl border border-slate-200 bg-white/70 p-3">
              <RadioGroupItem value={k} id={`${fieldId("audienceKind")}-${k}`} className="mt-0.5" />
              <Label htmlFor={`${fieldId("audienceKind")}-${k}`} className="flex flex-col gap-0.5 text-sm font-bold text-slate-800">
                {CAMPAIGN_AUDIENCE_LABEL[k]}
                <span className="font-medium text-slate-600">
                  {k === "ABERTO" ? "Qualquer pessoa elegível pode agendar." : "Exige escolher um parceiro cadastrado."}
                </span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        {errors.audienceKind && <p className={errorCls}>{errors.audienceKind}</p>}
        {form.audienceKind === "FECHADO_PARCEIRO" && (form.locationType === "PARCEIRO" ? (
          <p role="note" className={noteCls}>
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            O parceiro é escolhido na etapa Local e vale também para o público fechado.
          </p>
        ) : (
          <ParceiroPicker id={fieldId("partnerId")} label="Parceiro *" value={form.partner} error={errors.partnerId}
            hint="Obrigatório: o público é fechado para este parceiro. Escolha um cadastrado ou cadastre um novo aqui mesmo."
            onSelect={(p) => patch(selectPartnerPatch(form, p))} onClear={() => patch({ partner: null })} />
        ))}
      </fieldset>

      <DonorFieldsFieldset
        choices={Object.fromEntries(CONFIGURABLE_DONOR_FIELDS.map((k) => [k, effectiveRequiredChoice(form, k)])) as Record<ConfigurableDonorField, FieldChoice>}
        onChange={(field, choice) => patch({ requiredFields: { ...form.requiredFields, [field]: choice } })}
        locks={hasAgePolicy(campanhaAgePolicy(form)) ? { birthDate: BIRTH_DATE_LOCK_TEXT } : {}}
        hints={{
          ...(effectiveRequiredChoice(form, "cpf") !== "REQUIRED"
            ? { cpf: "O CPF só é exigido se a agenda gerada dispensar o e-mail: aí ele vira a única identificação do doador. Prefira manter o e-mail obrigatório para não coletar o CPF." }
            : {}),
          birthDate: "Serve para conferir a idade mínima/máxima do doador no dia do horário.",
        }}
        intro="O nome é sempre obrigatório. Peça só o necessário (LGPD). Vale como padrão para agendas geradas depois. Agendas já existentes não mudam."
        errors={errors} fieldId={fieldId} />

      <div className="border-t border-slate-100 pt-4">
        {area("preDonationGuidance", "Orientações pré-doação", L.preDonationGuidance, {
          rows: 4, placeholder: "Ex.: alimente-se bem, hidrate-se, leve documento com foto…",
          hint: "Orientações gerais para o doador. As instruções enviadas por e-mail seguem na própria agenda.",
        })}
      </div>
    </div>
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
