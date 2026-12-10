import { describe, it, expect } from 'vitest';
import { clampAlternation, initialAlternation, insertStep, moveStepTo, selectableRooms, stepAlternationText, stepToValues, toggleId, validateStep } from './workflowStepLogic';

const room = (id: number, services: number[] = []) =>
  ({ id, name: `S${id}`, unit_id: 1, room_type: 'sala', max_capacity: 1, services: services.map((s) => ({ id: s })) }) as any;

describe('workflowStepLogic', () => {
  it('stepToValues usa room_ids local ou as salas do servidor, sem repetição', () => {
    expect(stepToValues({ name: 'A', is_optional: 1, rooms: [{ id: 2 }, { id: 2 }, { id: 3 }] })).toEqual({ name: 'A', is_optional: true, room_ids: [2, 3] });
    expect(stepToValues({ name: 'B', is_optional: 0, room_ids: [5], rooms: [{ id: 9 }] })).toEqual({ name: 'B', is_optional: false, room_ids: [5] });
  });

  it('selectableRooms: salas do serviço + as já marcadas na etapa (mesmo fora do serviço)', () => {
    const all = [room(1, [10]), room(2, [11]), room(3, [])];
    expect(selectableRooms(all, 10, []).map((r) => r.id)).toEqual([1]);
    expect(selectableRooms(all, 10, [3]).map((r) => r.id)).toEqual([1, 3]);
    expect(selectableRooms(all, null, [2]).map((r) => r.id)).toEqual([2]);
  });

  it('validateStep', () => {
    expect(validateStep({ name: ' ', is_optional: false, room_ids: [1] })).toMatch(/nome/);
    expect(validateStep({ name: 'x'.repeat(101), is_optional: false, room_ids: [1] })).toMatch(/100/);
    expect(validateStep({ name: 'ok', is_optional: false, room_ids: [] })).toMatch(/sala/);
    expect(validateStep({ name: 'ok', is_optional: false, room_ids: [1] })).toBeNull();
  });

  it('toggleId liga/desliga sem mutar', () => {
    const base = [1, 2];
    expect(toggleId(base, 3)).toEqual([1, 2, 3]);
    expect(toggleId(base, 1)).toEqual([2]);
    expect(base).toEqual([1, 2]);
  });

  it('insertStep insere na posição e renumera; posição inválida vai ao fim', () => {
    const l = [{ name: 'a', step_order: 1 }, { name: 'b', step_order: 2 }];
    expect(insertStep(l, { name: 'x', step_order: 0 }, 1).map((s) => [s.name, s.step_order])).toEqual([['a', 1], ['x', 2], ['b', 3]]);
    expect(insertStep(l, { name: 'x', step_order: 0 }, 99).map((s) => s.name)).toEqual(['a', 'b', 'x']);
    expect(insertStep(l, { name: 'x', step_order: 0 }, 0).map((s) => s.name)).toEqual(['x', 'a', 'b']);
  });
});

import { missingForWorkflow } from './workflowStepLogic';

describe('missingForWorkflow', () => {
  it('lista o que falta, na ordem da tela', () => {
    expect(missingForWorkflow({ name: ' ', serviceId: null, stepCount: 0, editingStep: false })).toEqual(['nome do fluxo', 'serviço', 'ao menos uma etapa']);
    expect(missingForWorkflow({ name: 'F', serviceId: 1, stepCount: 2, editingStep: true })).toEqual(['concluir a etapa em edição']);
    expect(missingForWorkflow({ name: 'F', serviceId: 1, stepCount: 2, editingStep: false })).toEqual([]);
  });
});


describe('alternância por etapa e ordem', () => {
  it('texto da alternância', () => {
    expect(stepAlternationText(0)).toBe('Desligada: prioridades sempre na frente');
    expect(stepAlternationText(1)).toBe('Chama 1 normal após 1 prioridade');
    expect(stepAlternationText(3)).toBe('Chama 1 normal após 3 prioridades seguidas');
  });
  it('clampAlternation', () => {
    expect(clampAlternation(-2)).toBe(0);
    expect(clampAlternation(150)).toBe(100);
    expect(clampAlternation(2.9)).toBe(2);
    expect(clampAlternation(NaN)).toBe(0);
  });
  it('etapa antiga herda a regra das salas; a própria vale sobre elas', () => {
    const rooms = [{ id: 1, priority_alternation_count: 0 }, { id: 2, priority_alternation_count: 3 }];
    expect(initialAlternation({ priority_alternation_count: null, room_ids: [1, 2] }, rooms)).toBe(3);
    expect(initialAlternation({ priority_alternation_count: 0, room_ids: [2] }, rooms)).toBe(0);
    expect(initialAlternation({ room_ids: [1] }, rooms)).toBe(0);
    expect(initialAlternation({ rooms: [{ id: 2 }] }, rooms)).toBe(3);
  });
  it('moveStepTo renumera', () => {
    const l = [{ step_order: 1, n: 'a' }, { step_order: 2, n: 'b' }, { step_order: 3, n: 'c' }];
    expect(moveStepTo(l, 0, 2).map((s) => `${s.step_order}${s.n}`)).toEqual(['1b', '2c', '3a']);
    expect(moveStepTo(l, 1, 1)).toBe(l);
    expect(moveStepTo(l, 0, 9)).toBe(l);
  });
});
