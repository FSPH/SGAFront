import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Info } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { CampanhaWizard } from "@/components/captacao/campanha/CampanhaWizard";
import { cloneToForm } from "@/components/captacao/campanha/campanhaClone";
import { campanhaPath, parseCampanhaId, type CampanhaForm } from "@/components/captacao/campanha/campanhaLogic";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignDetail } from "@/shared/captacaoCampanha";

/** /captacao/campanhas/nova: assistente de nova campanha (nasce em rascunho). Com `?clone=:id`, parte de uma cópia (sem datas). */
export default function CaptacaoCampanhaWizardPage() {
  const navigate = useNavigate();
  const { units, services, loading, error } = useCaptacaoCatalog();
  const cloneRaw = useSearchParams()[0].get("clone");
  const cloneId = cloneRaw === null ? null : parseCampanhaId(cloneRaw);
  const [clone, setClone] = useState<{ form: CampanhaForm; sourceName: string } | null>(null);
  const [cloneError, setCloneError] = useState<string | null>(cloneRaw !== null && cloneId === null ? "Campanha de origem inválida." : null);
  const [cloneLoading, setCloneLoading] = useState(cloneId !== null);
  const { showAlert, alertModal } = useAlert();
  const redirectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Cancela o redirecionamento pendente se a tela for fechada antes.
  useEffect(() => () => clearTimeout(redirectTimer.current), []);

  useEffect(() => {
    if (cloneId === null) return;
    let alive = true;
    captacaoService.getCampanha(cloneId)
      .then((src) => { if (alive) setClone({ form: cloneToForm(src), sourceName: src.name }); })
      .catch((e) => { if (alive) setCloneError(errorMessage(e, "Não foi possível carregar a campanha de origem.")); })
      .finally(() => { if (alive) setCloneLoading(false); });
    return () => { alive = false; };
  }, [cloneId]);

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
      <AsyncBlock loading={loading || cloneLoading} error={error ?? cloneError} skeletonClassName="h-64">
        {clone && (
          <p role="note" className="mb-4 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>Cópia de “{clone.sourceName}”: informe o período (e a janela de inscrição, se houver) e confira o código antes de criar.</span>
          </p>
        )}
        <CampanhaWizard units={units} services={services} initialForm={clone?.form} onDone={done} onCancel={() => navigate("/captacao/campanhas")} />
      </AsyncBlock>
      {alertModal}
    </CaptacaoShell>
  );
}
