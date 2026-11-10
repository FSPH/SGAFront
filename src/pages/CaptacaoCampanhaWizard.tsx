import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CampanhaWizard } from "@/components/captacao/campanha/CampanhaWizard";
import { campanhaPath } from "@/components/captacao/campanha/campanhaLogic";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { useAlert } from "@/hooks/useAlert";
import type { CampaignDetail } from "@/shared/captacaoCampanha";

/** /captacao/campanhas/nova: assistente de nova campanha (nasce em rascunho). */
export default function CaptacaoCampanhaWizardPage() {
  const navigate = useNavigate();
  const { units, services, loading, error } = useCaptacaoCatalog();
  const { showAlert, alertModal } = useAlert();
  const redirectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Cancela o redirecionamento pendente se a tela for fechada antes.
  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  const done = (created: CampaignDetail) => {
    showAlert({
      title: "Campanha criada",
      description: `"${created.name}" ficou como rascunho. Ative-a quando estiver pronta e gere as agendas da campanha.`,
      type: "success",
    });
    redirectTimer.current = setTimeout(() => navigate(campanhaPath(created.id)), 600);
  };

  return (
    <CaptacaoShell title="Nova campanha" subtitle="Passo a passo até criar">
      <AsyncBlock loading={loading} error={error} skeletonClassName="h-64">
        <CampanhaWizard units={units} services={services} onDone={done} onCancel={() => navigate("/captacao/campanhas")} />
      </AsyncBlock>
      {alertModal}
    </CaptacaoShell>
  );
}
