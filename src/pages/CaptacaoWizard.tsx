import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { AgendaNotFound } from "@/components/captacao/AgendaNotFound";
import { parseAgendaId } from "@/components/captacao/captacaoLogic";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { AgendaWizard } from "@/components/captacao/wizard/AgendaWizard";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import type { Agenda } from "@/shared/captacao";

/** /captacao/agendas/nova (criar) e /captacao/agendas/:id/editar (retomar rascunho ou editar). */
export default function CaptacaoWizardPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { units, services, loading: catalogLoading, error: catalogError } = useCaptacaoCatalog();
  const { showAlert, alertModal } = useAlert();
  const editingId = parseAgendaId(id);
  const invalidId = id !== undefined && editingId == null;
  const redirectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [loading, setLoading] = useState(parseAgendaId(id) != null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (editingId == null) return;
    setLoading(true);
    setError(null);
    try {
      setAgenda(await captacaoService.getAgenda(editingId));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a agenda."));
    } finally {
      setLoading(false);
    }
  }, [editingId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar (padrão do projeto)
  useEffect(() => { void load(); }, [load]);
  // Cancela o redirecionamento pendente se a tela for fechada antes.
  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  const done = (saved: Agenda) => {
    showAlert({
      title: saved.status === "ACTIVE" ? "Agenda publicada" : "Agenda salva",
      description: saved.status === "ACTIVE" ? `"${saved.name}" já pode receber agendamentos pelo site.` : `"${saved.name}" ficou como ${saved.status === "DRAFT" ? "rascunho" : "inativa"}.`,
      type: "success",
    });
    redirectTimer.current = setTimeout(() => navigate("/captacao/agendas"), 600);
  };

  return (
    <CaptacaoShell title={editingId != null ? "Editar agenda" : "Nova agenda"} subtitle="Passo a passo até publicar">
      {invalidId ? <AgendaNotFound /> : (
        <AsyncBlock loading={catalogLoading || loading} error={catalogError ?? error} onRetry={editingId != null ? load : undefined} skeletonClassName="h-64">
          <AgendaWizard key={agenda?.id ?? "nova"} units={units} services={services} initialAgenda={agenda}
            onDone={done} onCancel={() => navigate("/captacao/agendas")} />
        </AsyncBlock>
      )}
      {alertModal}
    </CaptacaoShell>
  );
}
