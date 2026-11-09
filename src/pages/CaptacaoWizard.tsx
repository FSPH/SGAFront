import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { AgendaWizard } from "@/components/captacao/wizard/AgendaWizard";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { useAlert } from "@/hooks/useAlert";
import type { Agenda } from "@/shared/captacao";

/** /captacao/agendas/nova (criar). Editar/retomar é a configuração da agenda (/captacao/agendas/:id/configurar). */
export default function CaptacaoWizardPage() {
  const navigate = useNavigate();
  const { units, services, loading, error } = useCaptacaoCatalog();
  const { showAlert, alertModal } = useAlert();
  const redirectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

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
    <CaptacaoShell title="Nova agenda" subtitle="Passo a passo até publicar">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-64">
        <AgendaWizard units={units} services={services} initialAgenda={null}
          onDone={done} onCancel={() => navigate("/captacao/agendas")} />
      </AsyncBlock>
      {alertModal}
    </CaptacaoShell>
  );
}
