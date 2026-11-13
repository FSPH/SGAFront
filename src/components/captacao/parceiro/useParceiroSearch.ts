import { useEffect, useRef, useState } from "react";
import { captacaoService } from "@/services/captacaoService";
import { PARTNER_SEARCH_MIN, type PartnerDto } from "@/shared/captacaoParceiro";
import { errorMessage } from "../captacaoLogic";

export const PARCEIRO_SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 10;

export type ParceiroSearchStatus = "idle" | "loading" | "ok" | "error";

export interface ParceiroSearch {
  status: ParceiroSearchStatus;
  items: PartnerDto[];
  error: string | null;
  /** Termo (já aparado) a que `items` se refere. */
  settledQuery: string;
  retry: () => void;
}

interface Settled {
  /** Chave da busca atendida: termo + tentativa. */
  key: string;
  items: PartnerDto[];
  error: string | null;
}

/**
 * Busca de parceiros ATIVOS por nome, para o seletor. Espera uma pausa na digitação (debounce) e só consulta com termo vazio
 * (primeiros ativos) ou com {@link PARTNER_SEARCH_MIN}+ caracteres; um único caractere fica `idle`. Cada consulta tem um
 * número (`reqId`): resposta de busca anterior, ou que chega depois de desligar o hook, é descartada.
 */
export function useParceiroSearch(query: string, enabled: boolean): ParceiroSearch {
  const trimmed = query.trim();
  const [debounced, setDebounced] = useState(trimmed);
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(trimmed), PARCEIRO_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [trimmed]);

  const runnable = enabled && (debounced === "" || debounced.length >= PARTNER_SEARCH_MIN);
  const key = `${debounced}#${attempt}`;

  useEffect(() => {
    if (!runnable) return;
    const req = ++reqId.current;
    captacaoService.listParceiros({ q: debounced || undefined, active: true, page: 1, limit: PAGE_SIZE })
      .then((res) => { if (req === reqId.current) setSettled({ key, items: res.items, error: null }); })
      .catch((e: unknown) => {
        if (req === reqId.current) setSettled({ key, items: [], error: errorMessage(e, "Não foi possível buscar os parceiros.") });
      });
    return () => { reqId.current++; };
  }, [runnable, debounced, key]);

  // Termo curto demais fica parado; na pausa de digitação e na consulta em curso o estado é "loading" (nunca "sem resultado" antes da hora).
  const tooShort = trimmed.length > 0 && trimmed.length < PARTNER_SEARCH_MIN;
  let status: ParceiroSearchStatus;
  if (!enabled || tooShort) status = "idle";
  else if (trimmed !== debounced || settled?.key !== key) status = "loading";
  else status = settled.error ? "error" : "ok";

  return {
    status,
    items: status === "ok" ? settled!.items : [],
    error: status === "error" ? settled!.error : null,
    settledQuery: debounced,
    retry: () => setAttempt((n) => n + 1),
  };
}
