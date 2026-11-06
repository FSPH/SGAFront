import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Service, Unit } from "@/services/adminService";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import { CONFIGURABLE_DONOR_FIELDS, globalConsentIssues, hasText, type Agenda, type AgendaStatus } from "@/shared/captacao";
import { AgendaRulesEditor } from "../AgendaRulesEditor";
import { BlockedDatesEditor } from "../BlockedDatesEditor";
import { QuestionnaireEditor } from "../QuestionnaireEditor";
import {
  FIELD_ORDER, agePolicyOf, apiFields, consentErrorMessage, errorMessage, fieldId, pickStepErrors, stepOfField, toForm, toPayload, validateAgendaForm, type FormState,
} from "../captacaoLogic";
import { useGlobalConsent } from "../useGlobalConsent";
import { AudienceStep, CapacityStep, GeneralStep } from "./FormSteps";
import { ReviewStep } from "./ReviewStep";
import { Stepper, type StepperStep } from "./Stepper";

const WIZARD_STEPS: readonly StepperStep[] = [
  { id: "general", label: "Dados gerais" },
  { id: "capacity", label: "Capacidade" },
  { id: "rules", label: "Horários" },
  { id: "blocks", label: "Bloqueios" },
  { id: "audience", label: "Público e dados" },
  { id: "questionnaire", label: "Questionário" },
  { id: "review", label: "Revisão" },
];

const STEP = { general: 0, capacity: 1, rules: 2, blocks: 3, audience: 4, questionnaire: 5, review: 6 } as const;
const LAST = WIZARD_STEPS.length - 1;
/** Etapas cujos campos são gravados na própria agenda ao avançar. */
const FORM_STEPS: readonly number[] = [STEP.general, STEP.capacity, STEP.audience];

interface AgendaWizardProps {
  units: Unit[];
  services: Service[];
  /** Agenda existente (rascunho a retomar ou edição); nula = nova agenda. */
  initialAgenda: Agenda | null;
  defaultUnitId?: number;
  /** Concluiu pela etapa de revisão (agenda já gravada com a situação escolhida). */
  onDone: (agenda: Agenda) => void;
  onCancel: () => void;
}

type EditorKey = "rules" | "blocks" | "questionnaire";
/** Etapa (índice) -> editor com rascunho local que pode ter alterações não salvas. */
const EDITOR_OF_STEP: Record<number, EditorKey | undefined> = { [STEP.rules]: "rules", [STEP.blocks]: "blocks", [STEP.questionnaire]: "questionnaire" };

const primaryBtn = "bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black min-h-[44px] rounded-xl hover:opacity-95";

/**
 * Wizard de agenda. Etapas 1-2 acumulam estado local; ao avançar da 2 a agenda é criada como RASCUNHO (regras,
 * bloqueios e questionário exigem `agendaId`). Depois cada etapa grava via captacaoService e a revisão aplica a
 * situação final (só ATIVA se as regras de ativação passam). Serve também para retomar/editar uma agenda.
 */
export const AgendaWizard: React.FC<AgendaWizardProps> = ({ units, services, initialAgenda, defaultUnitId, onDone, onCancel }) => {
  const [agenda, setAgenda] = useState<Agenda | null>(initialAgenda);
  const [form, setForm] = useState<FormState>(() => toForm(initialAgenda, defaultUnitId));
  const [slugTouched, setSlugTouched] = useState(!!initialAgenda);
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(initialAgenda ? LAST : 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Muda a cada gravação, para a pré-visualização recarregar. */
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState<Record<EditorKey, boolean>>({ rules: false, blocks: false, questionnaire: false });
  const { confirm, showAlert, alertModal } = useAlert();
  const globalConsent = useGlobalConsent();
  // Callbacks estáveis: os editores desfazem o "sujo" ao desmontar quando a identidade muda.
  const onRulesDirty = useCallback((d: boolean) => setDirty((cur) => (cur.rules === d ? cur : { ...cur, rules: d })), []);
  const onBlocksDirty = useCallback((d: boolean) => setDirty((cur) => (cur.blocks === d ? cur : { ...cur, blocks: d })), []);
  const onQuestionnaireDirty = useCallback((d: boolean) => setDirty((cur) => (cur.questionnaire === d ? cur : { ...cur, questionnaire: d })), []);
  const anyDirty = dirty.rules || dirty.blocks || dirty.questionnaire;

  // Fechar/recarregar a aba com alterações não salvas.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  /** Executa `action` direto ou, com alterações não salvas (na etapa atual, ou em qualquer uma ao sair), pede confirmação. */
  const guard = (action: () => void, leaving = false) => {
    const editor = EDITOR_OF_STEP[step];
    const unsaved = leaving ? anyDirty : !!editor && dirty[editor];
    if (!unsaved) return action();
    confirm(
      "Alterações não salvas",
      "Esta etapa tem alterações que ainda não foram salvas (use o botão de salvar da etapa). Se continuar, elas ficam apenas nesta tela e serão perdidas ao sair do assistente.",
      action, "Continuar sem salvar", "Voltar e salvar",
    );
  };

  const patch = useCallback((changes: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...changes }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(changes)) {
        delete next[k];
        if (k === "donorEmailMode") delete next["requiredFields.cpf"];
        if (k === "requiredFields") for (const f of CONFIGURABLE_DONOR_FIELDS) delete next[`requiredFields.${f}`];
      }
      return next;
    });
  }, []);

  /** Situação usada nas gravações intermediárias: a da agenda (nunca ativa sem passar pela revisão). */
  const interimStatus: AgendaStatus = agenda?.status ?? "DRAFT";
  const publishedId = agenda?.publishedQuestionnaireId ?? null;

  const activationIssues = useMemo(() => Object.values(validateAgendaForm({ ...form, status: "ACTIVE" })), [form]);
  /** Consentimento GLOBAL insuficiente para ativar (só administrador consegue ler o global; os demais veem a recusa do back). */
  const consentIssues = useMemo(
    () => (globalConsent.consent ? globalConsentIssues(globalConsent.consent, { publishedQuestionnaireId: publishedId, ...agePolicyOf(form) }) : []),
    [globalConsent.consent, publishedId, form],
  );
  const consentBlocksActivation = consentIssues.length > 0 || globalConsent.loading;

  const goTo = (target: number, errs: Record<string, string> = {}) => {
    setStep(target);
    setMaxReached((m) => Math.max(m, target));
    setErrors(errs);
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) setTimeout(() => document.getElementById(fieldId(first))?.focus(), 0);
  };

  const mergeAgenda = (saved: Agenda) => {
    setAgenda((cur) => ({ ...cur, ...saved }));
    setRevision((r) => r + 1);
  };

  /** Erros do servidor: campos conhecidos levam à etapa do primeiro; o resto vai ao resumo. */
  const handleServerError = (err: unknown) => {
    const consentMessage = consentErrorMessage(err);
    if (consentMessage) {
      setGeneralError(consentMessage);
      void globalConsent.reload();
      return;
    }
    const fields = apiFields(err);
    const known = Object.fromEntries(Object.entries(fields).filter(([k]) => stepOfField(k) !== undefined));
    const unknown = Object.entries(fields).filter(([k]) => stepOfField(k) === undefined).map(([, v]) => v);
    const steps = Object.keys(known).map((k) => stepOfField(k) as number);
    if (steps.length) goTo(Math.min(...steps), known);
    setGeneralError(unknown.length ? unknown.join(" ") : steps.length ? "Revise os campos destacados." : errorMessage(err));
  };

  /** Aviso pós-salvar: pedidos pendentes seguem valendo pela política antiga; a nova vale só para os novos. */
  const warnPolicyChange = (saved: Agenda, then?: () => void) => {
    const pending = saved.deliveryPolicyChange?.pendingConfirmations ?? 0;
    if (pending <= 0) return false;
    showAlert({
      title: "Política de e-mail alterada",
      description: `${pending} ${pending === 1 ? "pedido pendente continua valendo" : "pedidos pendentes continuam valendo"}; a mudança vale para os novos agendamentos.`,
      type: "warning", confirmLabel: "Entendido", onConfirm: then,
    });
    return true;
  };

  const interimForm = (): FormState => ({ ...form, status: interimStatus });

  /** Grava os dados da agenda (cria o rascunho na 1ª vez). */
  const persist = async (): Promise<Agenda> => {
    const payload = toPayload(interimForm());
    const saved = agenda ? await captacaoService.updateAgenda(agenda.id, payload) : await captacaoService.createAgenda(payload);
    mergeAgenda(saved);
    setForm((f) => ({ ...f, status: saved.status }));
    warnPolicyChange(saved);
    return saved;
  };

  const doNext = async () => {
    setGeneralError(null);
    // Valida o formulário inteiro com a situação intermediária e fica com os erros das etapas até a atual.
    const all = validateAgendaForm(interimForm());
    const upTo = Object.fromEntries(Object.entries(all).filter(([k]) => (stepOfField(k) ?? Infinity) <= step));
    if (Object.keys(upTo).length > 0) {
      const earliest = Math.min(...Object.keys(upTo).map((k) => stepOfField(k) as number));
      goTo(earliest, pickStepErrors(upTo, earliest));
      return;
    }
    // Grava ao sair das etapas de formulário (a 2 cria o rascunho; as demais atualizam a agenda).
    if (agenda ? FORM_STEPS.includes(step) : step === STEP.capacity) {
      setSaving(true);
      try {
        await persist();
      } catch (e) {
        handleServerError(e);
        return;
      } finally {
        setSaving(false);
      }
    }
    goTo(step + 1);
  };

  const next = () => guard(() => void doNext());

  const finish = async () => {
    if (!agenda) return;
    setGeneralError(null);
    if (form.status === "ACTIVE" && consentBlocksActivation) {
      setGeneralError("O consentimento global está incompleto: configure-o em Admin > Configurações ou mantenha a agenda como rascunho.");
      return;
    }
    const all = validateAgendaForm(form);
    if (Object.keys(all).length > 0 && form.status === "ACTIVE") {
      const steps = Object.keys(all).map((k) => stepOfField(k)).filter((s): s is number => s !== undefined);
      goTo(steps.length ? Math.min(...steps) : STEP.review, all);
      setGeneralError("Revise os campos destacados antes de publicar.");
      return;
    }
    setSaving(true);
    try {
      const saved = await captacaoService.updateAgenda(agenda.id, toPayload(form));
      const done = { ...agenda, ...saved };
      if (!warnPolicyChange(saved, () => onDone(done))) onDone(done);
    } catch (e) {
      handleServerError(e);
    } finally {
      setSaving(false);
    }
  };

  const reloadAgenda = async () => {
    if (!agenda) return;
    try {
      mergeAgenda(await captacaoService.getAgenda(agenda.id));
    } catch (e) {
      setGeneralError(errorMessage(e, "Não foi possível atualizar a agenda."));
    }
  };

  const onEditorSaved = (saved: Agenda) => mergeAgenda(saved);
  const isFinal = step === LAST;
  const statuses: readonly AgendaStatus[] = agenda && agenda.status !== "DRAFT" ? ["DRAFT", "ACTIVE", "INACTIVE"] : ["DRAFT", "ACTIVE"];
  const nextLabel = saving
    ? "Salvando…"
    : step === STEP.capacity && !agenda
      ? "Salvar rascunho e continuar"
      : "Avançar";

  return (
    <div className="space-y-6">
      <Stepper steps={WIZARD_STEPS} current={step} maxReached={maxReached} onSelect={(i) => guard(() => goTo(i))} />

      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}

      <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-6 space-y-4">
        {step === STEP.general && (
          <GeneralStep form={form} errors={errors} patch={patch} units={units} services={services}
            slugTouched={slugTouched} onSlugTouched={() => setSlugTouched(true)} />
        )}
        {step === STEP.capacity && <CapacityStep form={form} errors={errors} patch={patch} />}
        {/* Editores com rascunho local ficam montados (só ocultos) para não perder linhas ao navegar entre etapas. */}
        {agenda && (
          <>
            <div hidden={step !== STEP.rules}>
              <h3 className="text-base font-black text-slate-800 mb-3">Horários de atendimento</h3>
              <AgendaRulesEditor key={agenda.id} agenda={agenda} onSaved={onEditorSaved} onDirtyChange={onRulesDirty} />
            </div>
            <div hidden={step !== STEP.blocks}>
              <h3 className="text-base font-black text-slate-800 mb-3">Bloqueios (opcional)</h3>
              <BlockedDatesEditor key={agenda.id} agenda={agenda} onSaved={onEditorSaved} onDirtyChange={onBlocksDirty} />
            </div>
            <div hidden={step !== STEP.questionnaire}>
              <h3 className="text-base font-black text-slate-800 mb-3">Questionário de triagem (opcional)</h3>
              <QuestionnaireEditor agendaId={agenda.id}
                healthConsentMissing={agenda.status === "ACTIVE" && !!globalConsent.consent && !hasText(globalConsent.consent.healthConsentText)}
                onPublished={() => void reloadAgenda()} onDirtyChange={onQuestionnaireDirty} />
            </div>
          </>
        )}
        {step === STEP.audience && <AudienceStep form={form} errors={errors} patch={patch} />}
        {step === STEP.review && agenda && (
          <ReviewStep form={form} agenda={agenda} units={units} services={services} statuses={statuses}
            activationIssues={form.status === "ACTIVE" ? activationIssues : []} statusError={errors.status}
            consent={{
              issues: consentIssues, loading: globalConsent.loading,
              unverifiable: !globalConsent.canRead || (!!globalConsent.error && !globalConsent.consent),
              onRecheck: () => void globalConsent.reload(),
            }}
            previewVersion={revision} onStatus={(status) => patch({ status })} />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" className="min-h-[44px]" onClick={() => guard(onCancel, true)} disabled={saving}>
          {agenda ? "Sair do assistente" : "Cancelar"}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-[44px] rounded-xl" disabled={step === 0 || saving} onClick={() => guard(() => goTo(step - 1))}>
            <ArrowLeft aria-hidden="true" /> Voltar
          </Button>
          {isFinal ? (
            <Button type="button" className={primaryBtn} disabled={saving || (form.status === "ACTIVE" && (activationIssues.length > 0 || consentBlocksActivation))} onClick={() => void finish()}>
              <Check aria-hidden="true" /> {saving ? "Salvando…" : form.status === "ACTIVE" ? "Publicar agenda" : "Salvar agenda"}
            </Button>
          ) : (
            <Button type="button" className={primaryBtn} disabled={saving} onClick={next}>
              {nextLabel} <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
      {alertModal}
    </div>
  );
};
