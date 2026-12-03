import { useCallback, useEffect, useState } from "react";
import { captacaoService } from "@/services/captacaoService";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { errorMessage } from "../captacaoLogic";

/** Tipos de ação cadastrados (todos, inclusive inativos; quem usa filtra). `add` insere um tipo recém-criado sem nova ida ao servidor. */
export function useActionTypes() {
  const [types, setTypes] = useState<ActionTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTypes((await captacaoService.listActionTypes()).items);
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar os tipos de ação."));
    } finally {
      setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const add = useCallback((t: ActionTypeDto) => setTypes((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t])), []);

  return { types, loading, error, reload: load, add };
}
