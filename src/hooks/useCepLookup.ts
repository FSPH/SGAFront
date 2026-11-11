import { useCallback, useEffect, useRef, useState } from "react";
import { lookupCep, type CepResult } from "@/services/cepService";

export type CepStatus = "idle" | "loading" | CepResult["status"];

/**
 * Estado da consulta de CEP. Uma consulta por vez: iniciar outra cancela a anterior; sair da tela cancela a pendente.
 * `search` devolve o resultado (ou null se foi cancelada/superada) para o chamador aplicar ao formulário.
 */
export function useCepLookup() {
  const [status, setStatus] = useState<CepStatus>("idle");
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const search = useCallback(async (zip: string): Promise<CepResult | null> => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setStatus("loading");
    const result = await lookupCep(zip, { signal: c.signal });
    if (c.signal.aborted) return null;
    setStatus(result.status);
    return result;
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setStatus("idle");
  }, []);

  return { status, search, reset };
}
