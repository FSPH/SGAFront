import React, { useMemo, useState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignDetail } from "@/shared/captacaoCampanha";
import { useDirtyReport } from "../useDirtyReport";
import {
  AudienceStep, BudgetStep, CoordinationStep, GoalsStep, IdentificationStep, LocationStep, PeriodStep, PromotionStep,
} from "./CampanhaSteps";
import { diffPayload, focusFirstError, splitServerError, toForm, toPayload, validateCampanhaForm } from "./campanhaLogic";
import { useCampanhaForm } from "./useCampanhaForm";

interface CampanhaDataFormProps {
  campanha: CampaignDetail;
  units: Unit[];
  services: Service[];
  /** Campanha gravada (detalhe atualizado). */
  onSaved: (campanha: CampaignDetail) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const primaryBtn = "bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black min-h-[44px] rounded-xl hover:opacity-95";
const card = "bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-6";
const divider = "border-t border-slate-100 pt-6";

/**
 * Aba "Dados" da campanha: os mesmos blocos do assistente numa página só e um único "Salvar dados". Envia só o que mudou
 * (PUT parcial). O status não é editado aqui: muda pelas ações do cabeçalho (PATCH /status).
 */
export const CampanhaDataForm: React.FC<CampanhaDataFormProps> = ({ campanha, units, services, onSaved, onDirtyChange }) => {
  const { form, setForm, errors, setErrors, patch, setName, setSlug, setCode } = useCampanhaForm(campanha);
  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const { showAlert, alertModal } = useAlert();

  const baseline = useMemo(() => toForm(campanha), [campanha]);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);
  useDirtyReport(dirty, onDirtyChange);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || saving) return;
    setGeneralError(null);
    const all = validateCampanhaForm(form);
    if (Object.keys(all).length > 0) {
      setErrors(all);
      setGeneralError("Revise os campos destacados.");
      focusFirstError(all);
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
      if (Object.keys(known).length > 0) {
        setErrors(known);
        focusFirstError(known);
      }
      setGeneralError(summary);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} noValidate aria-label="Dados da campanha" className="space-y-4">
      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}
      <div className={`${card} space-y-6`}>
        <IdentificationStep form={form} errors={errors} patch={patch} onName={setName} onSlug={setSlug} onCode={setCode} />
        <div className={divider}><PeriodStep form={form} errors={errors} patch={patch} timezoneLocked={campanha.agendas.length > 0} /></div>
        <div className={divider}>
          <LocationStep form={form} errors={errors} patch={patch} units={units} services={services} locked={campanha.agendas.length > 0} />
        </div>
        <div className={divider}><GoalsStep form={form} errors={errors} patch={patch} /></div>
        <div className={divider}><AudienceStep form={form} errors={errors} patch={patch} /></div>
        <div className={divider}><CoordinationStep form={form} errors={errors} patch={patch} /></div>
        <div className={divider}><PromotionStep form={form} errors={errors} patch={patch} /></div>
        <div className={divider}><BudgetStep form={form} errors={errors} patch={patch} /></div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {dirty && <span role="status" className="text-sm font-medium text-amber-800">Alterações não salvas</span>}
        <Button type="submit" className={primaryBtn} disabled={saving || !dirty} aria-busy={saving || undefined}>
          <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar dados"}
        </Button>
      </div>
      {alertModal}
    </form>
  );
};
