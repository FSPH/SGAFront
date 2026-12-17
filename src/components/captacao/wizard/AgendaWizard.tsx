import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Service, Unit } from "@/services/adminService";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import { hasText, type Agenda, type AgendaInput, type AgendaStatus } from "@/shared/captacao";
import { AgendaRulesEditor } from "../AgendaRulesEditor";
import { BlockedDatesEditor } from "../BlockedDatesEditor";
import { QuestionnaireEditor } from "../QuestionnaireEditor";
import {
  errorMessage, pickStepErrors, policyChangeNotice, splitServerError, stepOfField, toPayload, validateAgendaForm, type FormState,
} from "../captacaoLogic";
import { focusFirstError, useAgendaForm } from "../useAgendaForm";
import { useGlobalConsent } from "../useGlobalConsent";
import { AudienceStep, CapacityStep, GeneralStep, type LockableAgendaField } from "./FormSteps";
import { ReviewStep } from "./ReviewStep";
import { Stepper, type StepperStep } from "./Stepper";

const WIZARD_STEPS: readonly StepperStep[] = [
  { id: "general", label: "Dados gerais", description: "Nome, endereço e unidade" },
  { id: "capacity", label: "Capacidade", description: "Vagas e antecedência" },
  { id: "rules", label: "Horários", description: "Janelas de atendimento" },
  { id: "blocks", label: "Bloqueios", description: "Datas sem vagas" },
  { id: "audience", label: "Público e dados", description: "Usuário, e-mail e confirmação" },
  { id: "questionnaire", label: "Questionário", description: "Triagem prévia" },
  { id: "review", label: "Revisão", description: "Conferir e criar" },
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
  /** Valores iniciais de uma agenda NOVA (ex.: sugestão da campanha de origem); ignorados ao retomar/editar. */
  prefill?: Partial<FormState>;
  /** Campos de unidade/serviço que ficam travados (ex.: os da campanha de origem). */
  lockedFields?: readonly LockableAgendaField[];
  /** Cria o rascunho na etapa Capacidade (padrão: agenda avulsa). A campanha injeta a criação vinculada a ela. */
  createAgenda?: (payload: AgendaInput) => Promise<Agenda>;
  /** Concluiu pela etapa de revisão (agenda já gravada com a situação escolhida). */
  onDone: (agenda: Agenda) => void;
  onCancel: () => void;
}

type EditorKey = "rules" | "blocks" | "questionnaire";
/** Etapa (índice) -> editor com rascunho local que pode ter alterações não salvas. */
const EDITOR_OF_STEP: Record<number, EditorKey | undefined> = { [STEP.rules]: "rules", [STEP.blocks]: "blocks", [STEP.questionnaire]: "questionnaire" };

/**
 * Wizard de agenda. Etapas 1-2 acumulam estado local; ao avançar da 2 a agenda é criada como RASCUNHO (regras,
 * bloqueios e questionário exigem `agendaId`). Depois cada etapa grava via captacaoService e a revisão aplica a
 * situação final (só ATIVA se as regras de ativação passam). Serve também para retomar/editar uma agenda.
 */
export const AgendaWizard: React.FC<AgendaWizardProps> = ({
  units, services, initialAgenda, defaultUnitId, prefill, lockedFields, createAgenda = captacaoService.createAgenda, onDone, onCancel,
}) => {
  const [agenda, setAgenda] = useState<Agenda | null>(initialAgenda);
  // Slug sugerido (ex.: pela campanha) não acompanha mais o nome digitado.
  const [slugTouched, setSlugTouched] = useState(!!initialAgenda || !!prefill?.slug);
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(initialAgenda ? LAST : 0);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Muda a cada gravação, para a pré-visualização recarregar. */
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState<Record<EditorKey, boolean>>({ rules: false, blocks: false, questionnaire: false });
  const { confirm, showAlert, alertModal } = useAlert();
  const globalConsent = useGlobalConsent();
  const { form, setForm, errors, setErrors, patch, activationIssues, consentIssues, consentBlocksActivation } =
    useAgendaForm(initialAgenda, agenda?.publishedQuestionnaireId ?? null, globalConsent, defaultUnitId, prefill);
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

  /** Situação usada nas gravações intermediárias: a da agenda (nunca ativa sem passar pela revisão). */
  const interimStatus: AgendaStatus = agenda?.status ?? "DRAFT";

  const goTo = (target: number, errs: Record<string, string> = {}) => {
    setStep(target);
    setMaxReached((m) => Math.max(m, target));
    setErrors(errs);
    focusFirstError(errs);
  };

  const mergeAgenda = (saved: Agenda) => {
    setAgenda((cur) => ({ ...cur, ...saved }));
    setRevision((r) => r + 1);
  };

  /** Erros do servidor: campos conhecidos levam à etapa do primeiro; o resto vai ao resumo. */
  const handleServerError = (err: unknown) => {
    const { consentMessage, known, unknown } = splitServerError(err);
    if (consentMessage) {
      setGeneralError(consentMessage);
      void globalConsent.reload();
      return;
    }
    const steps = Object.keys(known).map((k) => stepOfField(k) as number);
    if (steps.length) goTo(Math.min(...steps), known);
    setGeneralError(unknown.length ? unknown.join(" ") : steps.length ? "Revise os campos destacados." : errorMessage(err));
  };

  /** Aviso pós-salvar: pedidos pendentes seguem valendo pela política antiga; a nova vale só para os novos. */
  const warnPolicyChange = (saved: Agenda, then?: () => void) => {
    const notice = policyChangeNotice(saved);
    if (!notice) return false;
    showAlert({ ...notice, type: "warning", confirmLabel: "Entendido", onConfirm: then });
    return true;
  };

  const interimForm = (): FormState => ({ ...form, status: interimStatus });

  /** Grava os dados da agenda (cria o rascunho na 1ª vez). */
  const persist = async (): Promise<Agenda> => {
    const payload = toPayload(interimForm());
    const saved = agenda ? await captacaoService.updateAgenda(agenda.id, payload) : await createAgenda(payload);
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
    <div className="flex flex-col items-start gap-4 lg:flex-row">
      <Stepper steps={WIZARD_STEPS} current={step} maxReached={maxReached} onSelect={(i) => guard(() => goTo(i))} />

      <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}

      <div className="flex flex-col gap-4 rounded-[14px] border border-border bg-card p-5">
        {step === STEP.general && (
          <GeneralStep form={form} errors={errors} patch={patch} units={units} services={services}
            slugTouched={slugTouched} onSlugTouched={() => setSlugTouched(true)} lockedFields={lockedFields} />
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

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" disabled={step === 0 || saving} onClick={() => guard(() => goTo(step - 1))}
          style={step === 0 ? { visibility: "hidden" } : undefined}>
          Voltar
        </Button>
        <span aria-live="polite" className="ml-auto text-[12.5px] text-slate-600">Etapa {step + 1} de {WIZARD_STEPS.length}: {WIZARD_STEPS[step].label}</span>
        <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" onClick={() => guard(onCancel, true)} disabled={saving}>
          {agenda ? "Sair do assistente" : "Descartar"}
        </Button>
        {isFinal ? (
          <Button type="button" className="h-10 rounded-[10px] px-5 font-bold" disabled={saving || (form.status === "ACTIVE" && (activationIssues.length > 0 || consentBlocksActivation))} onClick={() => void finish()}>
            {saving ? "Salvando…" : form.status === "ACTIVE" ? "Publicar agenda" : "Criar agenda"}
          </Button>
        ) : (
          <Button type="button" className="h-10 rounded-[10px] px-5 font-bold" disabled={saving} onClick={next}>
            {nextLabel}
          </Button>
        )}
      </div>
      </div>
      {alertModal}
    </div>
  );
};
