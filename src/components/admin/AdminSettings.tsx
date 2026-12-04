import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Save } from 'lucide-react';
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
  const [tab, setTab] = useState<'ocupacao' | 'consent'>('ocupacao');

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

  const tabs: { id: 'ocupacao' | 'consent'; label: string }[] = [
    { id: 'ocupacao', label: 'Ocupação das salas' },
    ...(canEditConsent ? [{ id: 'consent' as const, label: 'Consentimento da captação' }] : []),
  ];

  return (
    <div className="flex flex-col gap-4.5 gap-y-[18px]">
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Seções" className="flex gap-1.5">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" id={`cfg-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`cfg-pane-${t.id}`} onClick={() => setTab(t.id)}
              className={cn('h-[38px] rounded-full border px-4 text-[13px] font-bold', tab === t.id ? 'border-primary bg-accent text-secondary-foreground' : 'border-input bg-white text-slate-700')}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'ocupacao' && (
        <section role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? 'cfg-tab-ocupacao' : 'cfg-ocupacao-h'} id="cfg-pane-ocupacao" className="flex max-w-[900px] flex-col gap-[18px] rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-col gap-1">
            <h2 id="cfg-ocupacao-h" className="text-lg font-extrabold">Ocupação das salas</h2>
            <span className="text-[13px] text-slate-600">Valem para todas as salas que não têm valor próprio.</span>
          </div>
          <form
            className="flex flex-col gap-[18px]"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
            noValidate
          >
            <div className="grid gap-4 md:grid-cols-2">
              {FIELDS.map(({ key, label, hint }) => {
                const id = `setting-${key}`;
                const error = errors[key];
                return (
                  <div key={key} className="flex flex-col gap-1.5 rounded-xl border border-border p-3.5">
                    <Label htmlFor={id} className="text-[13.5px] font-extrabold">{label}</Label>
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
                      className="h-[42px] rounded-[10px] border-input bg-white px-3 text-[15px] font-bold"
                    />
                    {error && <p id={`${id}-error`} role="alert" className="text-xs font-bold text-red-700">{error}</p>}
                    <p id={`${id}-hint`} className="text-[12.5px] leading-snug text-slate-600">{hint}</p>
                  </div>
                );
              })}
            </div>

            {settings?.heartbeat_interval_s != null && (
              <p className="text-xs font-medium text-slate-600">Intervalo do sinal de vida (somente leitura): <strong>{settings.heartbeat_interval_s}s</strong></p>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={saving || !dirty} className="h-11 rounded-full px-6 text-sm font-bold">
                <Save className="size-4" aria-hidden="true" />
                {saving ? 'Salvando...' : 'Salvar configurações'}
              </Button>
            </div>
          </form>
        </section>
      )}

      {tab === 'consent' && canEditConsent && (
        <div role="tabpanel" id="cfg-pane-consent" aria-labelledby="cfg-tab-consent"><AdminConsentSettings /></div>
      )}
      {alertModal}
    </div>
  );
};
