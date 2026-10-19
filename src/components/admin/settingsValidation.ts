/** Validação client-side dos parâmetros globais, espelhando o backend (o backend segue sendo a autoridade). */

export interface SettingsFormValues {
  default_max_operators: string;
  occupancy_timeout_s: string;
  idle_timeout_s: string;
  idle_warning_s: string;
}

export type SettingsFormErrors = Partial<Record<keyof SettingsFormValues, string>>;

export const SETTINGS_LIMITS = {
  default_max_operators: { min: 1, max: 50 },
  occupancy_timeout_s: { min: 45, max: 600 }, // mínimo = 3x o intervalo de heartbeat (15s)
  idle_timeout_s: { min: 60, max: 86400 }, // 0 desabilita
  idle_warning_s: { min: 0, max: 86400 },
} as const;

function parseInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

export function validateSettings(values: SettingsFormValues): SettingsFormErrors {
  const errors: SettingsFormErrors = {};

  const maxOps = parseInteger(values.default_max_operators);
  const { default_max_operators: lm, occupancy_timeout_s: lo, idle_timeout_s: li, idle_warning_s: lw } = SETTINGS_LIMITS;
  if (maxOps === null) errors.default_max_operators = 'Informe um número inteiro.';
  else if (maxOps < lm.min || maxOps > lm.max) errors.default_max_operators = `Deve estar entre ${lm.min} e ${lm.max}.`;

  const occ = parseInteger(values.occupancy_timeout_s);
  if (occ === null) errors.occupancy_timeout_s = 'Informe um número inteiro de segundos.';
  else if (occ < lo.min || occ > lo.max) errors.occupancy_timeout_s = `Deve estar entre ${lo.min} e ${lo.max} segundos.`;

  const idle = parseInteger(values.idle_timeout_s);
  if (idle === null) errors.idle_timeout_s = 'Informe um número inteiro de segundos (0 desabilita).';
  else if (idle !== 0 && (idle < li.min || idle > li.max)) errors.idle_timeout_s = `Use 0 para desabilitar ou um valor entre ${li.min} e ${li.max} segundos.`;

  const warn = parseInteger(values.idle_warning_s);
  if (warn === null) errors.idle_warning_s = 'Informe um número inteiro de segundos.';
  else if (warn < lw.min || warn > lw.max) errors.idle_warning_s = `Deve estar entre ${lw.min} e ${lw.max} segundos.`;
  else if (idle !== null && idle > 0 && warn >= idle) errors.idle_warning_s = 'O aviso deve ocorrer antes do timeout de inatividade.';

  return errors;
}

export function toNumbers(values: SettingsFormValues) {
  return {
    default_max_operators: Number(values.default_max_operators),
    occupancy_timeout_s: Number(values.occupancy_timeout_s),
    idle_timeout_s: Number(values.idle_timeout_s),
    idle_warning_s: Number(values.idle_warning_s),
  };
}
