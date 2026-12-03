import React, { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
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
import { DATA_PANES, paneOfFirstError, type DataPane } from "./agendaDataPanes";
import { cn } from "@/lib/utils";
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

/** Agenda vinculada a campanha: unidade, serviço e fuso são os da campanha (o back recusa trocá-los: CAMPAIGN_LOCKED_FIELDS). */
const CAMPAIGN_LOCKED: readonly LockableAgendaField[] = ["unitId", "serviceId", "timezone"];
const CAMPAIGN_LOCKED_NOTE =
  "Esta agenda pertence a uma campanha: unidade, serviço e fuso horário são os da campanha e não podem ser trocados aqui. O período e a janela de inscrição da campanha também limitam as vagas oferecidas.";
const card = "rounded-[14px] border border-border bg-card p-5";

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
  const [pane, setPane] = useState<DataPane>("general");
  const { showAlert, alertModal } = useAlert();

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(toForm(agenda)), [form, agenda]);
  useDirtyReport(dirty, onDirtyChange);

  const statuses: readonly AgendaStatus[] = agenda.status !== "DRAFT" ? ["DRAFT", "ACTIVE", "INACTIVE"] : ["DRAFT", "ACTIVE"];
  const activating = form.status === "ACTIVE";

  const showErrors = (errs: Record<string, string>, summary: string) => {
    setErrors(errs);
    setGeneralError(summary);
    setPane(paneOfFirstError(errs)); // o campo com erro precisa estar visível para receber o foco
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

  const discard = () => { setForm(toForm(agenda)); setErrors({}); setGeneralError(null); };
  const hide = (p: DataPane) => pane !== p;

  return (
    <form onSubmit={(e) => void save(e)} noValidate aria-label="Dados da agenda" className="flex flex-col items-start gap-4 lg:flex-row">
      <nav aria-label="Seções dos dados" className="flex w-full flex-none flex-col gap-0.5 rounded-[14px] border border-border bg-card p-2.5 lg:sticky lg:top-4 lg:w-[236px] lg:self-start">
        {DATA_PANES.map((p, i) => {
          const on = pane === p.id;
          return (
            <button key={p.id} type="button" aria-current={on ? "step" : undefined} onClick={() => setPane(p.id)}
              className={cn("flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left", on ? "bg-accent text-secondary-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]" : "bg-white text-slate-700 hover:bg-muted")}>
              <span aria-hidden="true" className={cn("flex size-6 flex-none items-center justify-center rounded-full text-[11.5px] font-extrabold text-white", on ? "bg-primary" : "bg-slate-400")}>{i + 1}</span>
              <span className="flex min-w-0 flex-col gap-px">
                <span className="text-[13px] font-bold">{p.label}</span>
                <span className="text-[11.5px] font-medium text-slate-500">{p.description}</span>
              </span>
            </button>
          );
        })}
      </nav>

      <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
        {generalError && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {generalError}
          </p>
        )}

        {/* Todas as seções ficam montadas (só ocultas): o formulário é um só e a validação alcança qualquer campo. */}
        <div className={card} hidden={hide("general")}>
          <GeneralStep form={form} errors={errors} patch={patch} units={units} services={services}
            slugTouched={slugTouched} onSlugTouched={() => setSlugTouched(true)}
            lockedFields={agenda.campanhaId != null ? CAMPAIGN_LOCKED : undefined} lockedNote={CAMPAIGN_LOCKED_NOTE} />
        </div>
        <div className={card} hidden={hide("capacity")}><CapacityStep form={form} errors={errors} patch={patch} /></div>
        <div className={card} hidden={hide("audience")}><AudienceStep form={form} errors={errors} patch={patch} part="audience" /></div>
        <div className={card} hidden={hide("email")}><AudienceStep form={form} errors={errors} patch={patch} part="email" /></div>
        <div className={cn(card, "space-y-4")} hidden={hide("status")}>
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

        <div className="flex flex-wrap items-center justify-end gap-2">
          {dirty && <span role="status" className="mr-auto text-sm font-medium text-amber-800">Alterações não salvas</span>}
          <Button type="button" variant="outline" className="h-10 rounded-full px-[18px] font-bold" onClick={discard} disabled={saving || !dirty}>
            Descartar alterações
          </Button>
          <Button type="submit" className="h-10 rounded-full px-[18px] font-bold" disabled={saving || !dirty} aria-busy={saving || undefined}>
            {saving ? "Salvando…" : "Salvar dados"}
          </Button>
        </div>
      </div>
      {alertModal}
    </form>
  );
};
