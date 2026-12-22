import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService } from "@/services/notificacoesWhatsappService";
import type { ConvocacaoAuto } from "@/shared/notificacoesInternas";
import { notifErrorMessage } from "./notificacoesLogic";
import { useRemote } from "./useRemote";

/** DDD prioritário: vazio (sem prioridade) ou 2 dígitos de 11 a 99. */
export const dddError = (ddd: string): string | undefined =>
  ddd === "" || (/^\d{2}$/.test(ddd) && Number(ddd) >= 11) ? undefined : "Informe 2 dígitos (de 11 a 99) ou deixe vazio.";

/** Ligada exige a agenda do link da resposta SIM (mesma regra do back: AGENDA_OBRIGATORIA). */
export const agendaError = (enabled: boolean, agendaId: number | null): string | undefined =>
  enabled && agendaId === null ? "Escolha a agenda do link de agendamento para ligar a convocação automática." : undefined;

export interface Feedback { tone: "ok" | "error"; text: string }

/** Estado do cartão: carrega, edita um rascunho local e salva (a chave só grava no Salvar, após confirmar se for ligar). */
export function useConvocacaoAutomatica() {
  const load = useCallback(() => notificacoesWhatsappService.getConvocacaoAuto(), []);
  const remote = useRemote(load);
  const [saved, setSaved] = useState<ConvocacaoAuto | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [ddd, setDdd] = useState("");
  const [agendaId, setAgendaId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dddFromServer, setDddFromServer] = useState<string | undefined>();
  const [agendaFromServer, setAgendaFromServer] = useState<string | undefined>();

  const apply = (c: ConvocacaoAuto) => { setSaved(c); setEnabled(c.enabled); setDdd(c.dddPrioritario); setAgendaId(c.agendaId); };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (remote.data) apply(remote.data);
  }, [remote.data]);

  const localDddError = dddError(ddd);
  const localAgendaError = agendaError(enabled, agendaId);
  const dirty = saved !== null && (enabled !== saved.enabled || ddd !== saved.dddPrioritario || agendaId !== saved.agendaId);
  const ligando = saved !== null && enabled && !saved.enabled;

  const edit = (patch: { enabled?: boolean; ddd?: string; agendaId?: number | null }) => {
    if (patch.enabled !== undefined) setEnabled(patch.enabled);
    if (patch.ddd !== undefined) setDdd(patch.ddd.replace(/\D/g, "").slice(0, 2));
    if (patch.agendaId !== undefined) setAgendaId(patch.agendaId);
    setFeedback(null);
    setDddFromServer(undefined);
    setAgendaFromServer(undefined);
  };

  const save = useCallback(async () => {
    if (localDddError || localAgendaError) return;
    setSaving(true);
    setFeedback(null);
    try {
      apply(await notificacoesWhatsappService.updateConvocacaoAuto({ enabled, dddPrioritario: ddd, agendaId }));
      setFeedback({ tone: "ok", text: "Convocação automática salva." });
    } catch (e) {
      if (e instanceof ApiError && e.fields?.dddPrioritario) setDddFromServer(e.fields.dddPrioritario);
      // 400 (ligada sem agenda) ou 422 AGENDA_INDISPONIVEL: o motivo vai no campo da agenda
      if (e instanceof ApiError && e.fields?.agendaId) setAgendaFromServer(e.fields.agendaId);
      setFeedback({ tone: "error", text: notifErrorMessage(e, "Não foi possível salvar a convocação automática.", "whatsapp") });
    } finally {
      setSaving(false);
    }
  }, [enabled, ddd, agendaId, localDddError, localAgendaError]);

  return {
    remote, saved, enabled, ddd, agendaId, saving, feedback, dirty, ligando,
    dddError: localDddError ?? dddFromServer, agendaError: localAgendaError ?? agendaFromServer, edit, save,
  };
}
