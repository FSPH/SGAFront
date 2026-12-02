import { test, expect } from './support/fixtures';
import { adminApi } from './support/api';
import { occupyRoom, callSpecific, startAndFinish } from './support/operador';
import { SEED } from './support/seed';

const statusOf = (t: any) => t.status ?? t.ticket?.status;
const stepOf = (t: any) => t.currentStep ?? t.current_step ?? t.ticket?.currentStep;

test.describe('fluxo em duas etapas: a senha segue entre guichês', () => {
  test('finalizar a etapa 1 devolve a senha à fila da etapa 2; finalizar a etapa 2 conclui', async ({ operadorPage: page, seed }) => {
    const api = adminApi();
    const workflow = await api.post('/api/workflows', {
      name: `Fluxo E2E encaminhamento ${Date.now()}`,
      is_active: true,
      service_id: seed.serviceId,
      steps: [
        { name: 'Triagem', step_order: 1, room_ids: [seed.roomIds[0]] },
        { name: 'Coleta', step_order: 2, room_ids: [seed.roomIds[1]] },
      ],
    });
    try {
      const { ticket } = await api.post('/api/tickets', { service_id: seed.serviceId, unit_id: seed.unitId, customer_name: 'ENCAMINHA' });
      const number: string = ticket.ticket_number;
      expect(ticket.workflowId).toBe(workflow.id);
      expect(stepOf(ticket)).toBe(1);

      // etapa 1 (guichê 1): atende e finaliza => a senha NÃO termina, volta à fila na etapa 2
      await occupyRoom(page, SEED.rooms[0]);
      await callSpecific(page, number);
      const id = await startAndFinish(page);
      const afterStep1 = await api.get(`/api/tickets/${id}`);
      expect(statusOf(afterStep1)).toBe('waiting');

      // etapa 2 (guichê 2): o operador troca de local, chama a mesma senha e conclui
      await page.getByRole('button', { name: /Trocar Local/i }).click();
      await occupyRoom(page, SEED.rooms[1]);
      await callSpecific(page, number);
      await startAndFinish(page);
      const done = await api.get(`/api/tickets/${id}`);
      expect(statusOf(done)).toBe('finished');
    } finally {
      await api.delete(`/api/workflows/${workflow.id}`);
    }
  });
});
