/** Fusos oferecidos nos seletores de agenda e campanha (Brasil + Fernando de Noronha). Valor = nome IANA. */
export const TIMEZONE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "America/Sao_Paulo", label: "Brasília (UTC−3) — America/Sao_Paulo" },
  { value: "America/Bahia", label: "Bahia (UTC−3) — America/Bahia" },
  { value: "America/Fortaleza", label: "Fortaleza (UTC−3) — America/Fortaleza" },
  { value: "America/Recife", label: "Recife (UTC−3) — America/Recife" },
  { value: "America/Belem", label: "Belém (UTC−3) — America/Belem" },
  { value: "America/Manaus", label: "Manaus (UTC−4) — America/Manaus" },
  { value: "America/Cuiaba", label: "Cuiabá (UTC−4) — America/Cuiaba" },
  { value: "America/Campo_Grande", label: "Campo Grande (UTC−4) — America/Campo_Grande" },
  { value: "America/Porto_Velho", label: "Porto Velho (UTC−4) — America/Porto_Velho" },
  { value: "America/Rio_Branco", label: "Rio Branco (UTC−5) — America/Rio_Branco" },
  { value: "America/Noronha", label: "Fernando de Noronha (UTC−2) — America/Noronha" },
];

/** Opções do seletor; mantém um valor atual fora da lista (dado legado) para não perdê-lo ao abrir o formulário. */
export function timezoneOptionsFor(current: string): readonly { value: string; label: string }[] {
  return !current || TIMEZONE_OPTIONS.some((o) => o.value === current) ? TIMEZONE_OPTIONS : [...TIMEZONE_OPTIONS, { value: current, label: current }];
}
