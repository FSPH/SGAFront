import { useCallback, useEffect, useState } from "react";
import { captacaoService } from "@/services/captacaoService";
import type { ConsentConfig } from "@/shared/captacao";
import { isAdminUser } from "@/utils/routePermissions";
import { errorMessage } from "./captacaoLogic";

export interface GlobalConsentState {
  /** Só administrador lê /consent-config (gestão/atendimento recebem 403): sem permissão não há chamada nem erro. */
  canRead: boolean;
  consent: ConsentConfig | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Consentimento global vigente, para o wizard/gestão avisarem quando falta texto exigido. Para quem não é
 * administrador devolve `canRead: false` e não chama a API (o back ainda recusaria qualquer ativação sem o global).
 */
export function useGlobalConsent(): GlobalConsentState {
  const canRead = isAdminUser();
  const [consent, setConsent] = useState<ConsentConfig | null>(null);
  const [loading, setLoading] = useState(canRead);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setError(null);
    try {
      setConsent(await captacaoService.getConsentConfig());
    } catch (e) {
      setError(errorMessage(e, "Não foi possível verificar o consentimento global."));
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar (padrão do projeto)
  useEffect(() => { void reload(); }, [reload]);

  return { canRead, consent, loading, error, reload };
}
