import React, { useMemo, useState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignDetail } from "@/shared/captacaoCampanha";
import { useDirtyReport } from "../useDirtyReport";
import { Stepper } from "../wizard/Stepper";
import {
  AudienceStep, BudgetStep, GoalsStep, IdentificationStep, LocationStep, PeriodStep, PromotionStep,
} from "./CampanhaSteps";
import {
  CAMPANHA_STEPS, CAMPANHA_STEP as STEP, diffPayload, firstErrorStep, focusFirstError, splitServerError, stepsWithErrors, toForm, toPayload, validateCampanhaForm,
} from "./campanhaLogic";
import { CampanhaInviteCard, InviteNote } from "./CampanhaInviteCard";
import { useCampanhaForm } from "./useCampanhaForm";

interface CampanhaDataFormProps {
  campanha: CampaignDetail;
  units: Unit[];
  services: Service[];
  /** Campanha gravada (detalhe atualizado). */
  onSaved: (campanha: CampaignDetail) => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** Seção aberta (índice de `CAMPANHA_STEPS`, sem a Revisão): controlada pelo gerenciador, que a usa para as dicas e para "Editar metas". */
  step: number;
  onStepChange: (step: number) => void;
  /** "Ver agendas vinculadas" (seção Público). */
  onViewAgendas: () => void;
}

const card = "rounded-[14px] border border-border bg-card p-5";
/** Seções da aba: as etapas do assistente, sem a Revisão. */
const DATA_SECTIONS = CAMPANHA_STEPS.slice(0, STEP.revisao);

/**
 * Aba "Dados" da campanha: os mesmos blocos do assistente numa página só e um único "Salvar dados". Envia só o que mudou
 * (PUT parcial). O status não é editado aqui: muda pelas ações do cabeçalho (PATCH /status).
 */
export const CampanhaDataForm: React.FC<CampanhaDataFormProps> = ({ campanha, units, services, onSaved, onDirtyChange, step, onStepChange, onViewAgendas }) => {
  const { form, setForm, errors, setErrors, patch, setName, setSlug, setCode } = useCampanhaForm(campanha);
  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const { showAlert, alertModal } = useAlert();

  const baseline = useMemo(() => toForm(campanha), [campanha]);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);
  useDirtyReport(dirty, onDirtyChange);
  const invalidSteps = useMemo(() => stepsWithErrors(errors, form), [errors, form]);

  /** Mostra os erros e abre a seção do primeiro campo com erro (precisa estar visível para receber o foco). */
  const showErrors = (errs: Record<string, string>) => {
    setErrors(errs);
    const target = firstErrorStep(errs, form);
    if (target !== null && target < STEP.revisao) onStepChange(target);
    focusFirstError(errs);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || saving) return;
    setGeneralError(null);
    const all = validateCampanhaForm(form);
    if (Object.keys(all).length > 0) {
      setGeneralError("Revise os campos destacados.");
      showErrors(all);
      return;
    }
    const changes = diffPayload(toPayload(baseline), toPayload(form));
    setSaving(true);
    try {
      const saved = await captacaoService.updateCampanha(campanha.id, changes);
      setErrors({});
      setForm(toForm(saved));
      onSaved(saved);
      showAlert({ title: "Dados salvos", description: `"${saved.name}" foi atualizada.`, type: "success" });
    } catch (err) {
      const { known, summary } = splitServerError(err);
      if (Object.keys(known).length > 0) showErrors(known);
      setGeneralError(summary);
    } finally {
      setSaving(false);
    }
  };

  /** Link de convite: só com público Fechado JÁ gravado (o token nasce do que está salvo). */
  const savedClosed = campanha.audienceKind === "FECHADO_PARCEIRO";
  const audienceExtra = form.audienceKind === "FECHADO_PARCEIRO"
    ? (savedClosed
      ? <CampanhaInviteCard campaignId={campanha.id} campaignName={campanha.name} />
      : <InviteNote>O link de convite é gerado depois de salvar a campanha com público Fechado.</InviteNote>)
    : savedClosed
      ? <InviteNote>Ao salvar com público Aberto, o link de convite atual deixa de funcionar e a campanha passa a aparecer na página pública de agendamento.</InviteNote>
      : null;

  const discard = () => { setForm(baseline); setErrors({}); setGeneralError(null); };
  const hide = (n: number) => step !== n;

  return (
    <form onSubmit={(e) => void save(e)} noValidate aria-label="Dados da campanha" className="flex flex-col items-start gap-4 lg:flex-row">
      <Stepper steps={DATA_SECTIONS} current={step} maxReached={DATA_SECTIONS.length - 1} invalidSteps={invalidSteps} showDone={false}
        onSelect={onStepChange} navLabel="Seções dos dados" />

      <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
        {generalError && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
          </p>
        )}
        {/* Todas as seções ficam montadas (só ocultas): o formulário é um só e a validação alcança qualquer campo. */}
        <div className={card} hidden={hide(STEP.identificacao)}>
          <IdentificationStep form={form} errors={errors} patch={patch} onName={setName} onSlug={setSlug} onCode={setCode} />
        </div>
        <div className={card} hidden={hide(STEP.periodo)}><PeriodStep form={form} errors={errors} patch={patch} timezoneLocked={campanha.agendas.length > 0} /></div>
        <div className={card} hidden={hide(STEP.local)}>
          <LocationStep form={form} errors={errors} patch={patch} units={units} services={services} locked={campanha.agendas.length > 0} />
        </div>
        <div className={card} hidden={hide(STEP.metas)}><GoalsStep form={form} errors={errors} patch={patch} /></div>
        <div className={card} hidden={hide(STEP.publico)}><AudienceStep form={form} errors={errors} patch={patch} onViewAgendas={onViewAgendas} audienceExtra={audienceExtra} /></div>
        <div className={card} hidden={hide(STEP.divulgacao)}><PromotionStep form={form} errors={errors} patch={patch} /></div>
        <div className={card} hidden={hide(STEP.orcamento)}><BudgetStep form={form} errors={errors} patch={patch} /></div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {dirty && <span role="status" className="mr-auto text-sm font-medium text-amber-800">Alterações não salvas</span>}
          <Button type="button" variant="outline" className="h-10 rounded-[10px] px-[18px] font-bold" onClick={discard} disabled={saving || !dirty}>
            Descartar alterações
          </Button>
          <Button type="submit" className="h-10 rounded-[10px] px-5 font-bold" disabled={saving || !dirty} aria-busy={saving || undefined}>
            <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar dados"}
          </Button>
        </div>
      </div>
      {alertModal}
    </form>
  );
};
