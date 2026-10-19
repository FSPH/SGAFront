export interface OverrideRow {
  serviceId: number | null;
  unitId: number | null;
  priority: string | null;
  waitMinutes: number | null;
}

export const MAX_OVERRIDES = 200;

/** Valida metas antes do PUT (espelha o contrato: 1..1440 min, até 200 overrides). */
export function validateTargets(defaultWait: number | null, rows: OverrideRow[]): string[] {
  const errors: string[] = [];
  const bad = (n: number | null) => n == null || !Number.isInteger(n) || n < 1 || n > 1440;
  if (defaultWait != null && bad(defaultWait)) errors.push("A meta padrão deve ser um número inteiro entre 1 e 1440 minutos.");
  if (rows.length > MAX_OVERRIDES) errors.push(`No máximo ${MAX_OVERRIDES} metas específicas.`);
  rows.forEach((r, i) => {
    if (bad(r.waitMinutes)) errors.push(`Meta específica ${i + 1}: informe de 1 a 1440 minutos.`);
  });
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const k = `${r.serviceId ?? ""}|${r.unitId ?? ""}|${r.priority ?? ""}`;
    if (seen.has(k)) errors.push(`Meta específica ${i + 1} duplica outra com o mesmo escopo.`);
    seen.add(k);
  });
  return errors;
}
