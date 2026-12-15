import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Service, Unit } from "@/services/adminService";
import {
  CAMPAIGN_AUDIENCE_KINDS, CAMPAIGN_AUDIENCE_LABEL, CAMPAIGN_LIMITS as L,
  CAMPAIGN_LOCATION_TYPES, CAMPAIGN_LOCATION_TYPE_LABEL, type CampaignAudienceKind, type CampaignLocationType,
} from "@/shared/captacaoCampanha";
import { CONFIGURABLE_DONOR_FIELDS, hasAgePolicy, type ConfigurableDonorField } from "@/shared/captacao";
import { BIRTH_DATE_LOCK_TEXT, type FieldChoice } from "../captacaoLogic";
import { errorCls } from "../fieldStyles";
import { ActionTypePicker } from "../tipos/ActionTypePicker";
import { DonorFieldsFieldset } from "../wizard/DonorFieldsFieldset";
import { AddressFields } from "../AddressFields";
import { FormField, inputCls as baseInputCls, type FieldAria } from "../FormField";
import { timezoneOptionsFor } from "../timezones";
import { ParceiroPicker } from "../parceiro/ParceiroPicker";
import {
  addressPartsOf, audienceKindPatch, campanhaAgePolicy, clearPartnerPatch, currentInheritedAddress, effectiveRequiredChoice, fieldId, inheritableAddress, locationTypePatch, parseInt0, partnerAddressOffer,
  selectPartnerPatch, unitPatch, withInheritedAddress, type CampanhaForm,
} from "./campanhaLogic";
import { FIRST_TIME_PCT_SUGGESTION } from "./campanhaGoals";
import { MetasEditor } from "./MetasEditor";
import { CampanhaMapPreview } from "./CampanhaMapPreview";
import { DateTimeField } from "./DateTimeField";

/** Contrato comum das etapas: estado único no pai; `patch` limpa o erro dos campos alterados. */
export interface CampanhaStepProps {
  form: CampanhaForm;
  errors: Record<string, string>;
  patch: (changes: Partial<CampanhaForm>) => void;
}

type StringKey = { [K in keyof CampanhaForm]: CampanhaForm[K] extends string ? K : never }[keyof CampanhaForm];

// Estilo do protótipo: cabeçalho de seção 16px/800 + subtítulo, rótulos 12.5px/700, dicas 12px e controles/botões de 40px.
const legendCls = "text-base font-extrabold text-slate-800";
const labelCls = "text-[12.5px] font-bold text-slate-700 normal-case tracking-normal ml-0";
const hintCls = "text-xs text-slate-600 mt-1";
const inputCls = (error?: string) => cn(baseInputCls(error), "h-10 rounded-[10px]");
const pillBtn = "h-10 rounded-full px-[18px] font-bold";
const areaCls = "rounded-xl border-slate-200 bg-slate-50";
const noteCls = "flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900";
const warnCls = "flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900";

/** Cabeçalho de seção: título 16px/800 (legend) e subtítulo. */
const SectionHead: React.FC<{ title: string; subtitle: string; className?: string }> = ({ title, subtitle, className }) => (
  <>
    <legend className={legendCls}>{title}</legend>
    <p className={cn(hintCls, "mt-0 mb-1", className)}>{subtitle}</p>
  </>
);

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
const Field: React.FC<FieldProps> = ({ path, ...props }) => <FormField id={fieldId(path)} labelClassName={labelCls} hintClassName={hintCls} {...props} />;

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
      <SectionHead title="Identificação" subtitle="Como a campanha é chamada e classificada pela equipe." className="md:col-span-2" />
      {text("name", "Nome da campanha", { required: true, maxLength: L.name.max, placeholder: "Ex.: Mutirão de Verão", className: "md:col-span-2", onValue: onName })}
      {text("slug", "Identificador (slug)", {
        required: true, maxLength: L.slug.max, mono: true, onValue: onSlug,
        hint: "Letras minúsculas, números e hífens. Sugerido a partir do nome; usado para sugerir o endereço das agendas.",
      })}
      {text("campaignCode", "Código da campanha", {
        required: true, maxLength: L.code.max, mono: true, onValue: onCode,
        hint: "Letras maiúsculas, números e hífen (3 a 20). Único por campanha; use nos relatórios e materiais.",
      })}
      <div className="space-y-1.5 md:col-span-2">
        <Label className={labelCls}>Tipo de ação *</Label>
        <ActionTypePicker id={fieldId("actionTypeId")} value={form.actionTypeId} error={errors.actionTypeId}
          onSelect={(t) => patch({ actionTypeId: String(t.id), actionTypeName: t.nome })} />
      </div>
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

const subLegendCls = "text-sm font-extrabold text-slate-700";

export const PeriodStep: React.FC<PeriodProps> = ({ timezoneLocked = false, ...props }) => {
  const { form, errors, patch } = props;
  return (
    <fieldset className="space-y-5">
      <SectionHead title="Período e inscrição" subtitle="Quando a campanha atende e quando as inscrições ficam abertas." />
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
        <legend className={subLegendCls}>Atendimentos</legend>
        <DateTimeField id={fieldId("startsOn")} label="Início dos atendimentos" required value={form.startsOn} fixedTime="00:00" error={errors.startsOn}
          hint="Começa às 00:00 do primeiro dia, no fuso da campanha." onChange={(startsOn) => patch({ startsOn })} />
        <DateTimeField id={fieldId("endsOn")} label="Fim dos atendimentos" required value={form.endsOn} fixedTime="23:59" error={errors.endsOn}
          hint="Inclusive: vai até 23:59 do último dia, que ainda oferece vagas." onChange={(endsOn) => patch({ endsOn })} />
      </fieldset>

      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <legend className={subLegendCls}>Janela de inscrição (opcional)</legend>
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

/** Cartão de opção (rádio) do protótipo: borda e fundo azuis quando selecionado. */
const RadioCard: React.FC<{ id: string; value: string; selected: boolean; title: string; description?: string }> = ({ id, value, selected, title, description }) => (
  <div className={cn("flex min-h-[44px] items-start gap-3 rounded-xl border p-3", selected ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white")}>
    <RadioGroupItem value={value} id={id} className="mt-0.5" />
    <Label htmlFor={id} className="flex flex-col gap-0.5 text-sm font-bold text-slate-800">
      {title}
      {description && <span className="text-[12.5px] font-medium text-slate-600">{description}</span>}
    </Label>
  </div>
);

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
      <SectionHead title="Local" subtitle="Onde a coleta acontece e qual serviço atende." className="md:col-span-2" />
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
        <span id={`${fieldId("locationType")}-label`} className={cn(labelCls, "block")}>Tipo de local *</span>
        <RadioGroup aria-labelledby={`${fieldId("locationType")}-label`} value={form.locationType} className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          onValueChange={(v) => patch(locationTypePatch(form, v as CampaignLocationType, units))}>
          {CAMPAIGN_LOCATION_TYPES.map((t) => (
            <RadioCard key={t} id={`${fieldId("locationType")}-${t}`} value={t} selected={form.locationType === t} title={CAMPAIGN_LOCATION_TYPE_LABEL[t]} />
          ))}
        </RadioGroup>
        {errors.locationType && <p className={errorCls}>{errors.locationType}</p>}
      </div>

      {form.locationType === "PARCEIRO" && (
        <div className="md:col-span-2 space-y-2">
          <ParceiroPicker id={fieldId("partnerId")} label="Parceiro *" value={form.partner} error={errors.partnerId}
            hint="Digite o nome para buscar parceiros cadastrados. Se não encontrar, o sistema oferece cadastrar um novo parceiro na hora — o endereço dele pré-preenche o local."
            onSelect={(p) => patch(selectPartnerPatch(form, p, units))} onClear={() => patch(clearPartnerPatch(form, units))} />
          {offer && (
            <div role="note" className={warnCls}>
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-2">
                <p>O endereço abaixo é diferente do endereço cadastrado do parceiro. Os dados digitados não foram alterados.</p>
                <Button type="button" variant="outline" className={pillBtn} onClick={() => patch(offer)}>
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
  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SectionHead title="Metas" subtitle="Quanto se espera atender e quais categorias acompanhar." className="md:col-span-2" />
        <p role="note" className={`md:col-span-2 ${noteCls}`}>
          <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span className="mx-1 inline-flex h-5 items-center rounded-full bg-blue-100 px-2 text-[11px] font-extrabold text-blue-800">somente indicadores</span>
          Servem para acompanhar o andamento e nunca bloqueiam agendamentos.
        </p>
        {integer("goalDonors", "Meta de participantes", { required: true, hint: `Comparecimentos esperados. De 1 a ${max}.`, placeholder: "Ex.: 300" })}
        <div className="space-y-2">
          {integer("goalFirstTimePct", "Participantes de primeira vez (%)", { hint: "Opcional. De 0 a 100.", placeholder: "Sem meta" })}
          {form.goalFirstTimePct.trim() === "" && (
            <Button type="button" variant="outline" className={pillBtn} onClick={() => {
              patch({ goalFirstTimePct: String(FIRST_TIME_PCT_SUGGESTION) });
              // O botão some ao preencher: devolve o foco ao campo para não perdê-lo (teclado/leitor de tela).
              document.getElementById(fieldId("goalFirstTimePct"))?.focus();
            }}>
              Aplicar sugestão ({FIRST_TIME_PCT_SUGGESTION}%)
            </Button>
          )}
        </div>
      </fieldset>
      <div className="border-t border-slate-100 pt-4">
        <MetasEditor goals={form.customGoals} errors={errors} onChange={(customGoals) => patch({ customGoals })} />
      </div>
    </div>
  );
};

// ─── 5. Público ─────────────────────────────────────────────────────────────

interface AudienceProps extends CampanhaStepProps {
  /** Aba Dados: leva às agendas vinculadas (horários, vagas e dados do doador ficam em cada agenda). Ausente no assistente. */
  onViewAgendas?: () => void;
  /**
   * PONTO DE EXTENSÃO: conteúdo extra do bloco "Quem pode participar" (ex.: link de convite do público fechado). Renderizado logo
   * abaixo dos cartões Aberto/Fechado (usado: cartão do link de convite na edição e nota no assistente).
   */
  audienceExtra?: React.ReactNode;
}

export const AudienceStep: React.FC<AudienceProps> = ({ onViewAgendas, audienceExtra, ...props }) => {
  const { form, errors, patch } = props;
  const { integer, area } = useKit(props);
  const minAge = parseInt0(form.minAge);
  const needsMinors = minAge !== null && !Number.isNaN(minAge) && minAge < L.adultAge;
  return (
    <div className="space-y-6">
      <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SectionHead title="Público" subtitle="Faixa etária, requisitos e quem pode participar." className="md:col-span-3" />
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
            O participante menor precisa da autorização do responsável.
            {needsMinors && !form.acceptsMinors ? ` Idade mínima abaixo de ${L.adultAge} exige marcar esta opção.` : ""}
          </p>
          {errors.acceptsMinors && <p className={errorCls}>{errors.acceptsMinors}</p>}
        </div>
      </fieldset>

      <fieldset className="space-y-2 border-t border-slate-100 pt-4">
        <legend className={legendCls}>Quem pode participar</legend>
        <RadioGroup aria-label="Público da campanha" value={form.audienceKind} className="grid grid-cols-1 gap-2 md:grid-cols-2"
          onValueChange={(v) => patch(audienceKindPatch(form, v as CampaignAudienceKind))}>
          {CAMPAIGN_AUDIENCE_KINDS.map((k) => (
            <RadioCard key={k} id={`${fieldId("audienceKind")}-${k}`} value={k} selected={form.audienceKind === k} title={CAMPAIGN_AUDIENCE_LABEL[k]}
              description={k === "ABERTO" ? "Qualquer pessoa elegível pode agendar." : "Exige escolher um parceiro cadastrado."} />
          ))}
        </RadioGroup>
        {errors.audienceKind && <p className={errorCls}>{errors.audienceKind}</p>}
        {form.audienceKind === "FECHADO_PARCEIRO" && (form.locationType === "PARCEIRO" ? (
          <p role="note" className={noteCls}>
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            O parceiro é escolhido na seção Local e vale também para o público fechado.
          </p>
        ) : (
          <ParceiroPicker id={fieldId("partnerId")} label="Parceiro *" value={form.partner} error={errors.partnerId}
            hint="Obrigatório: o público é fechado para este parceiro. Escolha um cadastrado ou cadastre um novo aqui mesmo."
            onSelect={(p) => patch(selectPartnerPatch(form, p))} onClear={() => patch({ partner: null })} />
        ))}
        {audienceExtra}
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

      {onViewAgendas && (
        <div role="note" className={cn(noteCls, "items-center justify-between")}>
          <p className="flex items-start gap-2">
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            Definidos em cada agenda da campanha: horários, vagas e o formulário de agendamento.
          </p>
          <Button type="button" variant="outline" className={pillBtn} onClick={onViewAgendas}>Ver agendas vinculadas</Button>
        </div>
      )}

      <div className="border-t border-slate-100 pt-4">
        {area("preDonationGuidance", "Orientações antes do atendimento", L.preDonationGuidance, {
          rows: 4, placeholder: "Ex.: alimente-se bem, hidrate-se, leve documento com foto…",
          hint: "Orientações gerais para o participante. As instruções enviadas por e-mail seguem na própria agenda.",
        })}
      </div>
    </div>
  );
};

// ─── 6. Divulgação ──────────────────────────────────────────────────────────

export const PromotionStep: React.FC<CampanhaStepProps> = (props) => {
  const { text, area } = useKit(props);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <SectionHead title="Divulgação" subtitle="Texto exibido ao público e parâmetros de medição." className="md:col-span-3" />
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

// ─── 7. Orçamento e notas ───────────────────────────────────────────────────

export const BudgetStep: React.FC<CampanhaStepProps> = (props) => {
  const { text, area } = useKit(props);
  return (
    <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <SectionHead title="Orçamento e notas" subtitle="Uso interno da equipe." className="md:col-span-2" />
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
