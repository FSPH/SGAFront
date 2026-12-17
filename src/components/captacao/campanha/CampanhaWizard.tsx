import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info, Pencil, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignDetail } from "@/shared/captacaoCampanha";
import { Stepper } from "../wizard/Stepper";
import { CampanhaTips } from "./CampanhaTips";
import { DATA_TIPS } from "./campanhaTipTexts";
import {
  AudienceStep, BudgetStep, GoalsStep, IdentificationStep, LocationStep, PeriodStep, PromotionStep,
} from "./CampanhaSteps";
import { InviteNote } from "./CampanhaInviteCard";
import {
  CAMPANHA_STEPS, CAMPANHA_STEP as STEP, errorsOfStep, errorsUpToStep, firstErrorStep, focusFirstError, reviewWarnings, splitServerError, stepsWithErrors,
  summarizeForm, toForm, toPayload, validateCampanhaForm, type CampanhaForm,
} from "./campanhaLogic";
import { useCampanhaDraft } from "./useCampanhaDraft";
import { useCampanhaForm } from "./useCampanhaForm";

interface CampanhaWizardProps {
  units: Unit[];
  services: Service[];
  defaultUnitId?: number;
  /** Formulário pré-preenchido (cópia de outra campanha). Quando presente, o rascunho local não é usado. */
  initialForm?: CampanhaForm;
  /** Campanha criada (sempre em rascunho). */
  onDone: (campanha: CampaignDetail) => void;
  onCancel: () => void;
}

const LAST = CAMPANHA_STEPS.length - 1;
const primaryBtn = "h-10 rounded-[10px] px-5 font-bold";

/**
 * Assistente de nova campanha. Diferente da agenda, nada é gravado antes do fim: as etapas acumulam estado local e a
 * revisão cria a campanha (sempre em rascunho). Cada etapa valida seus campos (mesmas regras do back) antes de avançar.
 */
export const CampanhaWizard: React.FC<CampanhaWizardProps> = ({ units, services, defaultUnitId, initialForm, onDone, onCancel }) => {
  const { form, replaceForm, errors, setErrors, patch, setName, setSlug, setCode } = useCampanhaForm(null, { unitId: defaultUnitId }, initialForm);
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const { confirm, alertModal } = useAlert();

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(toForm(null, { unitId: defaultUnitId })), [form, defaultUnitId]);

  const draft = useCampanhaDraft({ enabled: !initialForm, form, dirty });
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Fechar/recarregar a aba com dados digitados e não enviados.
  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  const goTo = (target: number, errs: Record<string, string> = {}) => {
    setStep(target);
    setMaxReached((m) => Math.max(m, target));
    setErrors(errs);
    focusFirstError(errs);
  };

  const next = () => {
    setGeneralError(null);
    const upTo = errorsUpToStep(validateCampanhaForm(form), step, form);
    const earliest = firstErrorStep(upTo, form);
    if (earliest !== null) {
      goTo(earliest, errorsOfStep(upTo, earliest, form));
      return;
    }
    goTo(step + 1);
  };

  const submit = async () => {
    setGeneralError(null);
    const all = validateCampanhaForm(form);
    const earliest = firstErrorStep(all, form);
    if (earliest !== null) {
      goTo(earliest, errorsOfStep(all, earliest, form));
      setGeneralError("Revise os campos destacados antes de criar a campanha.");
      return;
    }
    setSaving(true);
    try {
      const created = await captacaoService.createCampanha(toPayload(form));
      draft.clear();
      onDone(created);
    } catch (e) {
      const { known, summary } = splitServerError(e);
      const target = firstErrorStep(known, form);
      if (target !== null) goTo(target, errorsOfStep(known, target, form));
      setGeneralError(summary);
    } finally {
      setSaving(false);
    }
  };

  const leave = () => { draft.clear(); onCancel(); };
  const cancel = () => (dirty ? confirm("Descartar a campanha?", "Os dados digitados ainda não foram salvos e serão perdidos.", leave, "Descartar", "Continuar editando") : leave());

  // Etapas já alcançadas que (ainda) têm erro: o indicador avisa sem depender de cor.
  const invalidSteps = useMemo(() => {
    const reached = new Set<number>();
    for (const i of stepsWithErrors(validateCampanhaForm(form), form)) if (i <= maxReached) reached.add(i);
    return reached;
  }, [form, maxReached]);

  const isFinal = step === LAST;
  const warnings = reviewWarnings(form);
  const sections = useMemo(() => (isFinal ? summarizeForm(form, units, services) : []), [isFinal, form, units, services]);

  return (
    <div className="space-y-4">
      {draft.offered && (
        <section aria-label="Rascunho salvo" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <p className="flex items-start gap-2">
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>Há um rascunho de nova campanha salvo só neste navegador, por até 3 dias (é apagado ao sair da conta). Deseja retomar de onde parou?</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className={primaryBtn} onClick={() => { const d = draft.resume(); if (d) replaceForm(d); }}>
              <RotateCcw aria-hidden="true" /> Retomar rascunho
            </Button>
            <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" onClick={() => { if (confirmDiscard) draft.discard(); else setConfirmDiscard(true); }}>
              {confirmDiscard ? "Confirmar descarte" : "Descartar rascunho"}
            </Button>
          </div>
        </section>
      )}

      {(draft.saved || draft.offered) && (
        <p className="inline-flex h-6 w-fit items-center rounded-full bg-slate-100 px-3 text-xs font-extrabold text-slate-700">Rascunho salvo neste navegador</p>
      )}
      <div className="flex flex-col items-start gap-4 lg:flex-row">
      <Stepper steps={CAMPANHA_STEPS} current={step} maxReached={maxReached} invalidSteps={invalidSteps} onSelect={(i) => goTo(i)}
        navLabel="Etapas da campanha" />

      <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}

      {!isFinal && <CampanhaTips tips={DATA_TIPS[step]} />}
      <div className="flex flex-col gap-4 rounded-[14px] border border-border bg-card p-5">
        {step === STEP.identificacao && <IdentificationStep form={form} errors={errors} patch={patch} onName={setName} onSlug={setSlug} onCode={setCode} />}
        {step === STEP.periodo && <PeriodStep form={form} errors={errors} patch={patch} />}
        {step === STEP.local && <LocationStep form={form} errors={errors} patch={patch} units={units} services={services} inheritOnMount />}
        {step === STEP.metas && <GoalsStep form={form} errors={errors} patch={patch} />}
        {step === STEP.publico && <AudienceStep form={form} errors={errors} patch={patch}
          audienceExtra={form.audienceKind === "FECHADO_PARCEIRO" ? <InviteNote>O link de convite é gerado depois de criar a campanha.</InviteNote> : null} />}
        {step === STEP.divulgacao && <PromotionStep form={form} errors={errors} patch={patch} />}
        {step === STEP.orcamento && <BudgetStep form={form} errors={errors} patch={patch} />}
        {isFinal && (
          <section aria-labelledby="campanha-review-h" className="space-y-4">
            <h3 id="campanha-review-h" className="text-base font-extrabold text-slate-800">Revisão</h3>
            <p className="-mt-3 text-xs text-slate-600">Confira os dados antes de criar. Dá para voltar e editar qualquer seção.</p>
            <p role="note" className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
              <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              A campanha é criada como <strong className="mx-1">rascunho</strong>: as agendas vinculadas só vão ao ar depois que você a ativar, e apenas dentro do período.
            </p>
            {warnings.map((w) => (
              <p key={w} role="alert" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {w}
              </p>
            ))}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {sections.map((s) => (
                <section key={s.step} aria-label={s.title} className="rounded-xl border border-slate-200 bg-white/80 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="text-sm font-black text-slate-800">{s.title}</h4>
                    <Button type="button" variant="ghost" size="sm" className="min-h-[44px] sm:min-h-8" aria-label={`Editar ${s.title}`} onClick={() => goTo(s.step)}>
                      <Pencil aria-hidden="true" /> Editar
                    </Button>
                  </div>
                  <dl className="space-y-1 text-sm">
                    {s.rows.map((r) => (
                      <div key={r.label} className="grid grid-cols-[8.5rem_1fr] gap-2">
                        <dt className="font-bold text-slate-600">{r.label}</dt>
                        <dd className="text-slate-800 break-words whitespace-pre-line line-clamp-4">{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" disabled={step === 0 || saving} onClick={() => goTo(step - 1)}
          style={step === 0 ? { visibility: "hidden" } : undefined}>
          Voltar
        </Button>
        <span aria-live="polite" className="ml-auto text-[12.5px] text-slate-600">Etapa {step + 1} de {CAMPANHA_STEPS.length}: {CAMPANHA_STEPS[step].label}</span>
        <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" onClick={cancel} disabled={saving}>Descartar</Button>
        {isFinal ? (
          <Button type="button" className="h-10 rounded-[10px] px-5 font-bold" disabled={saving} aria-busy={saving || undefined} onClick={() => void submit()}>
            {saving ? "Criando…" : "Criar campanha"}
          </Button>
        ) : (
          <Button type="button" className="h-10 rounded-[10px] px-5 font-bold" disabled={saving} onClick={next}>
            Continuar
          </Button>
        )}
      </div>
      </div>
      </div>
      {alertModal}
    </div>
  );
};
