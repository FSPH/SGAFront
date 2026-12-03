import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readKey } from "@/utils/storage";
import { draftKey, localStorageDraft, noopDraftStorage, normalizeDraftUserId, parseDraft, serializeDraft, type DraftStorage } from "./campanhaDraft";
import type { CampanhaForm } from "./campanhaLogic";

export const DRAFT_SAVE_DEBOUNCE_MS = 600;

/** Id do usuário logado (cache de sessão), se existir; usado para separar rascunhos entre pessoas no mesmo navegador. */
function sessionUserId(): string | null {
  const upf = readKey<{ user?: { id?: unknown }; id?: unknown }>("_upf");
  return normalizeDraftUserId(upf?.user?.id ?? upf?.id);
}

interface Options {
  /** Só a criação de campanha usa rascunho (não a edição nem a cópia). */
  enabled: boolean;
  form: CampanhaForm;
  /** O formulário difere do vazio (só então vale salvar). */
  dirty: boolean;
  storage?: DraftStorage;
}

/**
 * Rascunho local do assistente: oferece retomar/descartar o que ficou salvo, grava com debounce enquanto o formulário
 * muda (sem sobrescrever o rascunho oferecido antes da decisão) e limpa ao criar ou cancelar.
 */
export function useCampanhaDraft({ enabled, form, dirty, storage }: Options) {
  // Sem usuário identificado não há rascunho (storage no-op): nunca uma chave global.
  const uid = useMemo(() => (storage ? undefined : sessionUserId()), [storage]);
  const store = useMemo(() => {
    if (storage) return storage;
    const key = draftKey(uid);
    return key ? localStorageDraft(key) : noopDraftStorage;
  }, [storage, uid]);
  const [offered, setOffered] = useState<CampanhaForm | null>(() => {
    if (!enabled) return null;
    const raw = store.get();
    const parsed = parseDraft(raw, Date.now(), uid ?? (storage ? undefined : null));
    if (raw && !parsed) store.remove(); // inválido/expirado/versão antiga: limpa
    return parsed;
  });
  const cleared = useRef(false);
  // Já existe rascunho gravado (neste ou em outro momento): alimenta o selo "Rascunho salvo neste navegador".
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!enabled || !dirty || offered || cleared.current) return;
    const t = setTimeout(() => {
      store.set(serializeDraft(form, Date.now(), uid));
      if (store !== noopDraftStorage) setSaved(true);
    }, DRAFT_SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [enabled, dirty, offered, form, store, uid]);

  /** Aceita o rascunho oferecido e devolve o formulário salvo. */
  const resume = useCallback((): CampanhaForm | null => {
    const draft = offered;
    setOffered(null);
    return draft;
  }, [offered]);

  const discard = useCallback(() => {
    setOffered(null);
    setSaved(false);
    store.remove();
  }, [store]);

  /** Limpa de vez (campanha criada ou cancelamento explícito): nenhum salvamento pendente volta a gravar. */
  const clear = useCallback(() => {
    cleared.current = true;
    setOffered(null);
    setSaved(false);
    store.remove();
  }, [store]);

  return { offered, saved, resume, discard, clear };
}
