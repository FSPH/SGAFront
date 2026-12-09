import { useCallback, useRef, useState } from "react";

/**
 * Marca uma ação assíncrona (ativar/desativar/excluir) como em andamento: `pending` desabilita os botões da tela
 * e `track` ignora cliques repetidos enquanto a anterior não terminou.
 */
export function usePendingAction() {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const track = useCallback(async <T>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setPending(true);
    try { return await fn(); } finally { running.current = false; setPending(false); }
  }, []);
  return { pending, track };
}
