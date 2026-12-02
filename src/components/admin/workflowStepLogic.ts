import type { Room, WorkflowStep } from '@/shared/types';

export type StepValues = { name: string; is_optional: boolean; room_ids: number[] };

/** Valores editáveis de uma etapa (salas vêm de room_ids local ou, se ausente, da lista `rooms` do servidor). */
export function stepToValues(step: Pick<WorkflowStep, 'name' | 'is_optional' | 'room_ids' | 'rooms'>): StepValues {
  const ids: number[] = step.room_ids ?? (step.rooms ?? []).map((r: { id: number }) => r.id);
  return { name: step.name, is_optional: !!step.is_optional, room_ids: [...new Set(ids)] };
}

/**
 * Salas oferecidas na edição: as do serviço do fluxo + as já marcadas na etapa (mesmo que o vínculo com o serviço tenha
 * mudado), para nunca "sumir" uma sala existente da etapa sem o admin perceber.
 */
export function selectableRooms(allRooms: Room[], serviceId: number | null, selectedIds: number[]): Room[] {
  return allRooms.filter(
    (r) =>
      r.id !== undefined &&
      (selectedIds.includes(r.id) || (serviceId !== null && !!r.services?.some((s: { id: number }) => s.id === serviceId))),
  );
}

export function validateStep(v: StepValues): string | null {
  if (!v.name.trim()) return 'Informe o nome da etapa';
  if (v.name.trim().length > 100) return 'O nome da etapa deve ter até 100 caracteres';
  if (v.room_ids.length === 0) return 'Selecione ao menos uma sala ou guichê';
  return null;
}

export function toggleId(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** Insere `item` na posição `index` (0-based; fora do intervalo => fim) e renumera step_order. */
export function insertStep<T extends { step_order: number }>(list: T[], item: T, index: number): T[] {
  const at = Number.isInteger(index) && index >= 0 && index <= list.length ? index : list.length;
  const next = [...list.slice(0, at), item, ...list.slice(at)];
  return next.map((s, i) => ({ ...s, step_order: i + 1 }));
}

/** O que ainda falta para salvar o fluxo (mostrado ao lado do botão desabilitado). */
export function missingForWorkflow(f: { name: string; serviceId: number | null; stepCount: number; editingStep: boolean }): string[] {
  const out: string[] = [];
  if (!f.name.trim()) out.push('nome do fluxo');
  if (f.serviceId === null) out.push('serviço');
  if (f.stepCount === 0) out.push('ao menos uma etapa');
  if (f.editingStep) out.push('concluir a etapa em edição');
  return out;
}
