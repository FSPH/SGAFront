import { test, expect } from './support/fixtures';
import { adminApi } from './support/api';
import { occupyRoom, callSpecific, startAndFinish } from './support/operador';
import { SEED } from './support/seed';

test.describe('painel de display (tempo real)', () => {
  test('a chamada feita pelo operador aparece no painel sem recarregar (WebSocket)', async ({ adminPage: display, operadorPage: operador, seed }) => {
    const api = adminApi();
    const panel = await api.post('/api/admin/display-panels', {
      name: `Painel E2E ${Date.now()}`, service_ids: [seed.serviceId], room_ids: seed.roomIds, media_type: 'youtube', media_url: '',
    });
    try {
      await display.goto(`/#/display/${panel.id}`);
      await expect(display.getByRole('heading', { name: /Aguarde sua vez/i })).toBeVisible(); // painel ocioso

      const customer = `PAINEL ${Date.now().toString().slice(-6)}`;
      const { ticket } = await api.post('/api/tickets', { service_id: seed.serviceId, unit_id: seed.unitId, customer_name: customer });

      await occupyRoom(operador, SEED.rooms[0]);
      await callSpecific(operador, ticket.ticket_number);

      // o painel recebe o evento em tempo real: número e guichê chamados
      await expect(display.getByText(ticket.ticket_number).first()).toBeVisible({ timeout: 15_000 });
      await expect(display.getByText(SEED.rooms[0], { exact: false }).first()).toBeVisible();

      await startAndFinish(operador);
    } finally {
      await api.delete(`/api/admin/display-panels/${panel.id}`);
    }
  });
});
