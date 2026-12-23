import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService } from "@/services/notificacoesWhatsappService";
import { CONVOCACAO_COOLDOWN_MAX_DIAS, CONVOCACAO_MAX_DESTINATARIOS, type ConvocacaoAuto, type TipoAlvo } from "@/shared/notificacoesInternas";
import { notifErrorMessage } from "./notificacoesLogic";
import { useRemote } from "./useRemote";

/** DDD prioritário: vazio (sem prioridade) ou 2 dígitos de 11 a 99. */
export const dddError = (ddd: string): string | undefined =>
  ddd === "" || (/^\d{2}$/.test(ddd) && Number(ddd) >= 11) ? undefined : "Informe 2 dígitos (de 11 a 99) ou deixe vazio.";

/** Ligada exige a agenda do link da resposta SIM (mesma regra do back: AGENDA_OBRIGATORIA). */
export const agendaError = (enabled: boolean, agendaId: number | null): string | undefined =>
  enabled && agendaId === null ? "Escolha a agenda do link de agendamento para ligar a convocação automática." : undefined;

/** Teto de destinatários por convocação: inteiro de 1 a 500. */
export const maxError = (v: string): string | undefined =>
  /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= CONVOCACAO_MAX_DESTINATARIOS ? undefined : `Informe um número de 1 a ${CONVOCACAO_MAX_DESTINATARIOS}.`;

/** Cooldown por doador: vazio (usa o do servidor) ou inteiro de 0 a 365 dias. */
export const cooldownError = (v: string): string | undefined =>
  v === "" || (/^\d+$/.test(v) && Number(v) <= CONVOCACAO_COOLDOWN_MAX_DIAS) ? undefined : `Informe de 0 a ${CONVOCACAO_COOLDOWN_MAX_DIAS} dias ou deixe vazio.`;

export type EdicaoConvocacao = {
  enabled?: boolean; ddd?: string; agendaId?: number | null;
  tipoAlvo?: TipoAlvo; priorizarFrequencia?: boolean; priorizarRecencia?: boolean; max?: string; cooldown?: string;
};

export interface Feedback { tone: "ok" | "error"; text: string }

/** Estado do cartão: carrega, edita um rascunho local e salva (a chave só grava no Salvar, após confirmar se for ligar). */
export function useConvocacaoAutomatica() {
  const load = useCallback(() => notificacoesWhatsappService.getConvocacaoAuto(), []);
  const remote = useRemote(load);
  const [saved, setSaved] = useState<ConvocacaoAuto | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [ddd, setDdd] = useState("");
  const [agendaId, setAgendaId] = useState<number | null>(null);
  const [tipoAlvo, setTipoAlvo] = useState<TipoAlvo>("EXATO");
  const [priorizarFrequencia, setPriorizarFrequencia] = useState(true);
  const [priorizarRecencia, setPriorizarRecencia] = useState(true);
  const [max, setMax] = useState(String(CONVOCACAO_MAX_DESTINATARIOS));
  const [cooldown, setCooldown] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dddFromServer, setDddFromServer] = useState<string | undefined>();
  const [agendaFromServer, setAgendaFromServer] = useState<string | undefined>();

  const apply = (c: ConvocacaoAuto) => {
    setSaved(c); setEnabled(c.enabled); setDdd(c.dddPrioritario); setAgendaId(c.agendaId);
    setTipoAlvo(c.tipoAlvo); setPriorizarFrequencia(c.priorizarFrequencia); setPriorizarRecencia(c.priorizarRecencia);
    setMax(String(c.maxDestinatarios)); setCooldown(c.cooldownDias === null ? "" : String(c.cooldownDias));
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (remote.data) apply(remote.data);
  }, [remote.data]);

  const localDddError = dddError(ddd);
  const localAgendaError = agendaError(enabled, agendaId);
  const localMaxError = maxError(max);
  const localCooldownError = cooldownError(cooldown);
  const dirty =
    saved !== null &&
    (enabled !== saved.enabled || ddd !== saved.dddPrioritario || agendaId !== saved.agendaId || tipoAlvo !== saved.tipoAlvo ||
      priorizarFrequencia !== saved.priorizarFrequencia || priorizarRecencia !== saved.priorizarRecencia ||
      max !== String(saved.maxDestinatarios) || cooldown !== (saved.cooldownDias === null ? "" : String(saved.cooldownDias)));
  const ligando = saved !== null && enabled && !saved.enabled;

  const edit = (patch: EdicaoConvocacao) => {
    if (patch.enabled !== undefined) setEnabled(patch.enabled);
    if (patch.ddd !== undefined) setDdd(patch.ddd.replace(/\D/g, "").slice(0, 2));
    if (patch.agendaId !== undefined) setAgendaId(patch.agendaId);
    if (patch.tipoAlvo !== undefined) setTipoAlvo(patch.tipoAlvo);
    if (patch.priorizarFrequencia !== undefined) setPriorizarFrequencia(patch.priorizarFrequencia);
    if (patch.priorizarRecencia !== undefined) setPriorizarRecencia(patch.priorizarRecencia);
    if (patch.max !== undefined) setMax(patch.max.replace(/\D/g, "").slice(0, 3));
    if (patch.cooldown !== undefined) setCooldown(patch.cooldown.replace(/\D/g, "").slice(0, 3));
    setFeedback(null);
    setDddFromServer(undefined);
    setAgendaFromServer(undefined);
  };

  const save = useCallback(async () => {
    if (localDddError || localAgendaError || localMaxError || localCooldownError) return;
    setSaving(true);
    setFeedback(null);
    try {
      apply(
        await notificacoesWhatsappService.updateConvocacaoAuto({
          enabled, dddPrioritario: ddd, agendaId, tipoAlvo, priorizarFrequencia, priorizarRecencia,
          maxDestinatarios: Number(max), cooldownDias: cooldown === "" ? null : Number(cooldown),
        }),
      );
      setFeedback({ tone: "ok", text: "Convocação automática salva." });
    } catch (e) {
      if (e instanceof ApiError && e.fields?.dddPrioritario) setDddFromServer(e.fields.dddPrioritario);
      // 400 (ligada sem agenda) ou 422 AGENDA_INDISPONIVEL: o motivo vai no campo da agenda
      if (e instanceof ApiError && e.fields?.agendaId) setAgendaFromServer(e.fields.agendaId);
      setFeedback({ tone: "error", text: notifErrorMessage(e, "Não foi possível salvar a convocação automática.", "whatsapp") });
    } finally {
      setSaving(false);
    }
  }, [enabled, ddd, agendaId, tipoAlvo, priorizarFrequencia, priorizarRecencia, max, cooldown, localDddError, localAgendaError, localMaxError, localCooldownError]);

  return {
    remote, saved, enabled, ddd, agendaId, tipoAlvo, priorizarFrequencia, priorizarRecencia, max, cooldown, saving, feedback, dirty, ligando,
    dddError: localDddError ?? dddFromServer, agendaError: localAgendaError ?? agendaFromServer,
    maxError: localMaxError, cooldownError: localCooldownError, edit, save,
  };
}
