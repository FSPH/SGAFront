/** Tolerância (minutos) entre a chegada e o horário agendado antes de a Recepção avisar. */
export const ARRIVAL_TOLERANCE_MIN = 60;

export interface ArrivalNotice {
  kind: "early" | "late";
  /** Ex.: "Chegou 1h30 antes do horário". */
  text: string;
}

/** 45 -> "45 min"; 90 -> "1h30"; 120 -> "2h". */
export const formatMinutes = (total: number): string => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
};

/**
 * Compara o instante agendado (ISO em UTC: a diferença entre instantes independe do fuso da agenda) com `now`.
 * Só devolve aviso quando a diferença passa da tolerância; nunca bloqueia nada.
 */
export function arrivalNotice(slotStartIso: string, now: Date, toleranceMin: number = ARRIVAL_TOLERANCE_MIN): ArrivalNotice | null {
  const slot = new Date(slotStartIso).getTime();
  if (Number.isNaN(slot)) return null;
  const diffMin = Math.round((now.getTime() - slot) / 60_000);
  if (Math.abs(diffMin) <= toleranceMin) return null;
  const amount = formatMinutes(Math.abs(diffMin));
  return diffMin < 0
    ? { kind: "early", text: `Chegou ${amount} antes do horário` }
    : { kind: "late", text: `Chegou ${amount} depois do horário` };
}
