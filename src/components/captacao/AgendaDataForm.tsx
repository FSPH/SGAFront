import React, { useMemo, useState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import type { Service, Unit } from "@/services/adminService";
import { captacaoService } from "@/services/captacaoService";
import type { Agenda, AgendaStatus } from "@/shared/captacao";
import { errorMessage, groupRegras, policyChangeNotice, splitServerError, toForm, toPayload, validateAgendaForm } from "./captacaoLogic";
import { focusFirstError, useAgendaForm } from "./useAgendaForm";
import { useDirtyReport } from "./useDirtyReport";
import type { GlobalConsentState } from "./useGlobalConsent";
import { AudienceStep, CapacityStep, GeneralStep, type LockableAgendaField } from "./wizard/FormSteps";
import { StatusSection } from "./wizard/StatusSection";

interface AgendaDataFormProps {
  agenda: Agenda;
  units: Unit[];
  services: Service[];
  /** Consentimento global (lido uma vez pelo Manager, que também o usa no questionário). */
  globalConsent: GlobalConsentState;
  /** Agenda gravada (já mesclada com a atual). */
  onSaved: (agenda: Agenda) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const primaryBtn = "bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-black min-h-[44px] rounded-xl hover:opacity-95";
/** Agenda vinculada a campanha: unidade, serviço e fuso são os da campanha (o back recusa trocá-los: CAMPAIGN_LOCKED_FIELDS). */
const CAMPAIGN_LOCKED: readonly LockableAgendaField[] = ["unitId", "serviceId", "timezone"];
const CAMPAIGN_LOCKED_NOTE =
  "Esta agenda pertence a uma campanha: unidade, serviço e fuso horário são os da campanha e não podem ser trocados aqui. O período e a janela de inscrição da campanha também limitam as vagas oferecidas.";
const card = "bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-6";

/**
 * Aba "Dados" da configuração da agenda: mesmos campos do assistente (dados gerais, capacidade, público e textos dos
 * e-mails) mais a situação, com as mesmas regras de ativação/consentimento global. Um único "Salvar dados".
 */
export const AgendaDataForm: React.FC<AgendaDataFormProps> = ({ agenda, units, services, globalConsent, onSaved, onDirtyChange }) => {
  const { form, setForm, errors, setErrors, patch, activationIssues, consentIssues, consentBlocksActivation } =
    useAgendaForm(agenda, agenda.publishedQuestionnaireId ?? null, globalConsent);
  const [slugTouched, setSlugTouched] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const { showAlert, alertModal } = useAlert();

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(toForm(agenda)), [form, agenda]);
  useDirtyReport(dirty, onDirtyChange);

  const statuses: readonly AgendaStatus[] = agenda.status !== "DRAFT" ? ["DRAFT", "ACTIVE", "INACTIVE"] : ["DRAFT", "ACTIVE"];
  const activating = form.status === "ACTIVE";

  const showErrors = (errs: Record<string, string>, summary: string) => {
    setErrors(errs);
    setGeneralError(summary);
    focusFirstError(errs);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || saving) return;
    setGeneralError(null);
    if (activating && consentBlocksActivation) {
      setGeneralError("O consentimento global está incompleto: configure-o em Admin > Configurações ou mantenha a agenda como rascunho.");
      return;
    }
    const all = validateAgendaForm(form);
    if (Object.keys(all).length > 0) {
      showErrors(all, "Revise os campos destacados.");
      return;
    }
    setSaving(true);
    try {
      const saved = await captacaoService.updateAgenda(agenda.id, toPayload(form));
      const merged = { ...agenda, ...saved };
      setErrors({});
      setForm(toForm(merged));
      onSaved(merged);
      const notice = policyChangeNotice(saved);
      if (notice) showAlert({ ...notice, type: "warning", confirmLabel: "Entendido" });
      else showAlert({ title: "Dados salvos", description: `"${merged.name}" foi atualizada.`, type: "success" });
    } catch (err) {
      const { consentMessage, known, unknown } = splitServerError(err);
      if (consentMessage) {
        setGeneralError(consentMessage);
        void globalConsent.reload();
      } else if (Object.keys(known).length > 0) {
        showErrors(known, unknown.length ? unknown.join(" ") : "Revise os campos destacados.");
      } else {
        setGeneralError(unknown.length ? unknown.join(" ") : errorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} noValidate aria-label="Dados da agenda" className="space-y-4">
      {generalError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
        </p>
      )}

      <div className={`${card} space-y-6`}>
        <GeneralStep form={form} errors={errors} patch={patch} units={units} services={services}
          slugTouched={slugTouched} onSlugTouched={() => setSlugTouched(true)}
          lockedFields={agenda.campanhaId != null ? CAMPAIGN_LOCKED : undefined} lockedNote={CAMPAIGN_LOCKED_NOTE} />
        <div className="border-t border-slate-100 pt-6"><CapacityStep form={form} errors={errors} patch={patch} /></div>
        <div className="border-t border-slate-100 pt-6"><AudienceStep form={form} errors={errors} patch={patch} /></div>
      </div>

      <div className={`${card} space-y-4`}>
        <StatusSection status={form.status} statuses={statuses} activationIssues={activating ? activationIssues : []} statusError={errors.status}
          consent={{
            issues: consentIssues, loading: globalConsent.loading,
            unverifiable: !globalConsent.canRead || (!!globalConsent.error && !globalConsent.consent),
            onRecheck: () => void globalConsent.reload(),
          }}
          windowCount={groupRegras(agenda.regras ?? []).length}
          footerHint="A mudança de situação vale a partir de Salvar dados."
          onStatus={(status) => patch({ status })} />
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
