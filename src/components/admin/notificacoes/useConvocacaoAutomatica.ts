import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService } from "@/services/notificacoesWhatsappService";
import type { ConvocacaoAuto } from "@/shared/notificacoesInternas";
import { notifErrorMessage } from "./notificacoesLogic";
import { useRemote } from "./useRemote";

/** DDD prioritário: vazio (sem prioridade) ou 2 dígitos de 11 a 99. */
export const dddError = (ddd: string): string | undefined =>
  ddd === "" || (/^\d{2}$/.test(ddd) && Number(ddd) >= 11) ? undefined : "Informe 2 dígitos (de 11 a 99) ou deixe vazio.";

export interface Feedback { tone: "ok" | "error"; text: string }

/** Estado do cartão: carrega, edita um rascunho local e salva (a chave só grava no Salvar, após confirmar se for ligar). */
export function useConvocacaoAutomatica() {
  const load = useCallback(() => notificacoesWhatsappService.getConvocacaoAuto(), []);
  const remote = useRemote(load);
  const [saved, setSaved] = useState<ConvocacaoAuto | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [ddd, setDdd] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dddFromServer, setDddFromServer] = useState<string | undefined>();

  const apply = (c: ConvocacaoAuto) => { setSaved(c); setEnabled(c.enabled); setDdd(c.dddPrioritario); };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (remote.data) apply(remote.data);
  }, [remote.data]);

  const localDddError = dddError(ddd);
  const dirty = saved !== null && (enabled !== saved.enabled || ddd !== saved.dddPrioritario);
  const ligando = saved !== null && enabled && !saved.enabled;

  const edit = (patch: { enabled?: boolean; ddd?: string }) => {
    if (patch.enabled !== undefined) setEnabled(patch.enabled);
    if (patch.ddd !== undefined) setDdd(patch.ddd.replace(/\D/g, "").slice(0, 2));
    setFeedback(null);
    setDddFromServer(undefined);
  };

  const save = useCallback(async () => {
    if (localDddError) return;
    setSaving(true);
    setFeedback(null);
    try {
      apply(await notificacoesWhatsappService.updateConvocacaoAuto({ enabled, dddPrioritario: ddd }));
      setFeedback({ tone: "ok", text: "Convocação automática salva." });
    } catch (e) {
      if (e instanceof ApiError && e.fields?.dddPrioritario) setDddFromServer(e.fields.dddPrioritario);
      setFeedback({ tone: "error", text: notifErrorMessage(e, "Não foi possível salvar a convocação automática.", "whatsapp") });
    } finally {
      setSaving(false);
    }
  }, [enabled, ddd, localDddError]);

  return {
    remote, saved, enabled, ddd, saving, feedback, dirty, ligando,
    dddError: localDddError ?? dddFromServer, edit, save,
  };
}
