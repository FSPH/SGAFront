import { API_URL, adminApi, waitForApi } from './support/api';
import { limparResiduosCaptacao } from './support/captacao';
import { SEED } from './support/seed';

/**
 * Prepara os dados-base do E2E pela API real (também exercita o cadastro de unidade/serviço/sala): 1 unidade,
 * 1 serviço e 2 guichês vinculados a ele. Idempotente: reaproveita o que já existe pelo nome.
 */
export default async function globalSetup() {
  await waitForApi();
  const api = adminApi();

  // fluxos de execuções anteriores (inclusive interrompidas) mudariam o roteamento das senhas dos cenários seguintes
  for (const w of (await api.get('/api/workflows')) as any[]) {
    if (String(w.name).startsWith('Fluxo E2E')) await api.delete(`/api/workflows/${w.id}`);
  }

  // agendas e campanhas de execuções anteriores da Captação (nomes com prefixo próprio) saem do ar / são removidas
  await limparResiduosCaptacao();

  const units: any[] = await api.get('/api/admin/units');
  const unit = units.find((u) => u.name === SEED.unit) ?? (await api.post('/api/admin/units', { name: SEED.unit }));

  const services: any[] = await api.get('/api/admin/services');
  const service =
    services.find((s) => s.name === SEED.service) ??
    (await api.post('/api/admin/services', { name: SEED.service, prefix: SEED.prefix, color: '#2563eb', unit_id: unit.id }));

  const rooms: any[] = await api.get('/api/admin/rooms');
  const roomIds: number[] = [];
  for (const name of SEED.rooms) {
    const room =
      rooms.find((r) => r.name === name) ??
      (await api.post('/api/admin/rooms', { unit_id: unit.id, name, room_type: 'guiche', max_capacity: 1 }));
    roomIds.push(room.id);
    await api.post(`/api/admin/rooms/${room.id}/services`, { service_ids: [service.id] });
  }

  console.log(`[e2e] base pronta em ${API_URL}: unidade ${unit.id}, serviço ${service.id}, salas ${roomIds.join(',')}`);
}
