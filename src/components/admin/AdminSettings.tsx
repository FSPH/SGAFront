import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Settings, Save } from 'lucide-react';
import { adminService, type SystemSettings } from '@/services/adminService';
import { ApiError } from '@/lib/apiClient';
import { useAlert } from '@/hooks/useAlert';
import { isAdminUser } from '@/utils/routePermissions';
import { AdminConsentSettings } from './AdminConsentSettings';
import {
  validateSettings,
  toNumbers,
  type SettingsFormErrors,
  type SettingsFormValues,
} from './settingsValidation';

interface AdminSettingsProps {
  /** Valores atuais (null enquanto carrega). Atualizados em tempo real via settings_updated. */
  settings: SystemSettings | null;
  onSaved: (settings: SystemSettings) => void;
}

const toForm = (s: SystemSettings): SettingsFormValues => ({
  default_max_operators: String(s.default_max_operators),
  occupancy_timeout_s: String(s.occupancy_timeout_s),
  idle_timeout_s: String(s.idle_timeout_s),
  idle_warning_s: String(s.idle_warning_s),
});

const FIELDS: {
  key: keyof SettingsFormValues;
  label: string;
  hint: string;
}[] = [
  {
    key: 'default_max_operators',
    label: 'Operadores por sala (padrão)',
    hint: 'Usado pelas salas sem limite próprio. Cada sala pode sobrescrever este valor.',
  },
  {
    key: 'occupancy_timeout_s',
    label: 'Timeout de ocupação (s)',
    hint: 'Tempo sem sinal de vida até a vaga ser liberada automaticamente (aba fechada, queda de rede).',
  },
  {
    key: 'idle_timeout_s',
    label: 'Timeout de inatividade (s)',
    hint: 'Tempo sem atividade do operador até a liberação da sala. Use 0 para desabilitar.',
  },
  {
    key: 'idle_warning_s',
    label: 'Aviso de inatividade (s)',
    hint: 'Tempo sem atividade até exibir "Você ainda está aí?". Deve ser menor que o timeout de inatividade.',
  },
];

export const AdminSettings: React.FC<AdminSettingsProps> = ({ settings, onSaved }) => {
  const [values, setValues] = useState<SettingsFormValues | null>(settings ? toForm(settings) : null);
  const [errors, setErrors] = useState<SettingsFormErrors>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const { showAlert, alertModal } = useAlert();
  // O consentimento global da Captação é só-administrador no back (/consent-config): os demais perfis nem veem a seção.
  const [canEditConsent] = useState(() => isAdminUser());

  // Sincroniza com o servidor (carga inicial e settings_updated) sem sobrescrever edição em andamento.
  useEffect(() => {
    if (!settings || dirty) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValues(toForm(settings));
  }, [settings, dirty]);

  if (!values) {
    return <p className="text-sm text-slate-400 font-medium">Carregando configurações...</p>;
  }

  const handleChange = (key: keyof SettingsFormValues, raw: string) => {
    setValues({ ...values, [key]: raw });
    setDirty(true);
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };

  const handleSave = async () => {
    const found = validateSettings(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    // PUT parcial: só envia o que mudou, para não sobrescrever alteração simultânea de outro admin.
    const next = toNumbers(values);
    const current = settings ? toNumbers(toForm(settings)) : null;
    const changed = Object.fromEntries(
      Object.entries(next).filter(([k, v]) => !current || current[k as keyof typeof next] !== v),
    );
    if (Object.keys(changed).length === 0) {
      setDirty(false);
      return;
    }

    setSaving(true);
    try {
      const saved = await adminService.updateSettings(changed);
      setValues(toForm(saved));
      setDirty(false);
      onSaved(saved);
      showAlert({ title: 'Configurações salvas', description: 'Os novos parâmetros já estão em vigor.', type: 'success' });
    } catch (error) {
      if (error instanceof ApiError && error.fields) {
        setErrors(error.fields as SettingsFormErrors);
      } else {
        showAlert({
          title: 'Erro ao salvar',
          description: error instanceof Error ? error.message : 'Não foi possível salvar as configurações.',
          type: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
          <Settings className="w-5 h-5 text-indigo-600" aria-hidden="true" /> Configurações de Ocupação
        </h3>
        <p className="text-xs text-slate-400 font-medium mt-0.5">
          Parâmetros globais de ocupação de salas e inatividade dos operadores.
        </p>
      </div>

      <form
        className="bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-6 space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        noValidate
      >
        {FIELDS.map(({ key, label, hint }) => {
          const id = `setting-${key}`;
          const error = errors[key];
          return (
            <div key={key} className="space-y-2">
              <Label htmlFor={id} className="text-xs font-black text-slate-600 uppercase tracking-wider ml-1">
                {label}
              </Label>
              <Input
                id={id}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values[key]}
                onChange={(e) => handleChange(key, e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
                className={`h-11 rounded-xl border-slate-200 bg-slate-50 ${error ? 'border-red-400' : ''}`}
              />
              {error && (
                <p id={`${id}-error`} role="alert" className="text-red-500 text-[10px] ml-1 font-bold uppercase">
                  {error}
                </p>
              )}
              <p id={`${id}-hint`} className="text-[10px] text-slate-400 font-medium ml-1">
                {hint}
              </p>
            </div>
          );
        })}

        {settings?.heartbeat_interval_s != null && (
          <p className="text-[11px] text-slate-500 font-medium ml-1">
            Intervalo do sinal de vida (somente leitura): <strong>{settings.heartbeat_interval_s}s</strong>
          </p>
        )}

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            disabled={saving || !dirty}
            className="bg-gradient-to-r from-violet-500 to-indigo-600 text-white font-black"
          >
            <Save className="w-4 h-4 mr-2" aria-hidden="true" />
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </form>
      {canEditConsent && (
        <div className="pt-6 border-t border-slate-200/70">
          <AdminConsentSettings />
        </div>
      )}
      {alertModal}
    </div>
  );
};
