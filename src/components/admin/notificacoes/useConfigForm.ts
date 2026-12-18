import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import type { NotifChannel, NotifConfig } from "@/shared/notificacoesInternas";
import { channelApi } from "./channels";
import {
  mapApiFields, notifErrorMessage, toDraft, toInput, validateDraft, type ConfigDraft, type ConfigErrors,
} from "./notificacoesLogic";

export interface ConfigForm {
  draft: ConfigDraft | null;
  config: NotifConfig | null;
  errors: ConfigErrors;
  loading: boolean;
  loadError: string | null;
  saving: boolean;
  dirty: boolean;
  /** Mensagem geral do último salvamento (sucesso/erro sem campo). */
  feedback: { tone: "ok" | "error"; text: string } | null;
  set: <K extends keyof ConfigDraft>(key: K, value: ConfigDraft[K]) => void;
  save: () => Promise<void>;
  reload: () => void;
}

/** Estado do formulário de configuração, compartilhado pelas abas Geral e Mensagem (um único PUT /config). */
export function useConfigForm(channel: NotifChannel = "email"): ConfigForm {
  const api = channelApi(channel);
  const [config, setConfig] = useState<NotifConfig | null>(null);
  const [draft, setDraft] = useState<ConfigDraft | null>(null);
  const [errors, setErrors] = useState<ConfigErrors>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<ConfigForm["feedback"]>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setLoadError(null);
    api.getConfig()
      .then((c) => { if (!cancelled) { setConfig(c); setDraft(toDraft(c)); setDirty(false); } })
      .catch((e: unknown) => { if (!cancelled) setLoadError(notifErrorMessage(e, "Não foi possível carregar a configuração.", channel)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tick, api, channel]);

  const set = useCallback(<K extends keyof ConfigDraft>(key: K, value: ConfigDraft[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setDirty(true);
    setFeedback(null);
  }, []);

  const save = useCallback(async () => {
    if (!draft) return;
    const found = validateDraft(draft, channel);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setFeedback({ tone: "error", text: "Corrija os campos destacados (nas abas Geral e Mensagem)." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await api.updateConfig(toInput(draft));
      setConfig(saved);
      setDraft(toDraft(saved));
      setDirty(false);
      setFeedback({ tone: "ok", text: "Configuração salva." });
    } catch (e) {
      if (e instanceof ApiError && e.fields && Object.keys(e.fields).length > 0) setErrors(mapApiFields(e.fields));
      setFeedback({ tone: "error", text: notifErrorMessage(e, "Não foi possível salvar a configuração.", channel) });
    } finally {
      setSaving(false);
    }
  }, [draft, api, channel]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { draft, config, errors, loading, loadError, saving, dirty, feedback, set, save, reload };
}
