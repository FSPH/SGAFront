import { useEffect, useState } from "react";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { adminService, type PriorityType } from "@/services/adminService";
import { offerablePriorities } from "@/utils/priorityTypes";

/**
 * Catálogo da Recepção: unidades e serviços (reuso da Captação) + tipos de prioridade oferecíveis (ativos, sem o "agendado").
 * As três leituras estão na allowlist do back que exige só acesso à aplicação (não administrador).
 */
export function useReceptionCatalog() {
  const base = useCaptacaoCatalog();
  const [priorityTypes, setPriorityTypes] = useState<PriorityType[]>([]);
  const [priorityLoading, setPriorityLoading] = useState(true);
  const [priorityError, setPriorityError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminService.getPriorityTypes()
      .then((types) => { if (!cancelled) setPriorityTypes(offerablePriorities(types).filter((t) => t.is_active !== 0)); })
      .catch((e) => { if (!cancelled) setPriorityError(errorMessage(e, "Não foi possível carregar os tipos de prioridade.")); })
      .finally(() => { if (!cancelled) setPriorityLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return {
    units: base.units.filter((u) => u.is_active !== 0),
    services: base.services.filter((s) => s.is_active !== 0),
    priorityTypes,
    loading: base.loading || priorityLoading,
    error: base.error ?? priorityError,
  };
}
