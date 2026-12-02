import { test, expect } from './support/fixtures';
import { adminApi } from './support/api';
import { SEED } from './support/seed';

test.describe('fila: totem -> operador', () => {
  test('cidadão retira a senha no totem e ela entra na fila do serviço', async ({ adminPage: page, seed }) => {
    const api = adminApi();
    const waiting = async () => ((await api.get('/api/tickets/waiting')) as any[]);
    const before = (await waiting()).length;

    await page.goto(`/#/totem/${seed.unitId}`);
    await page.getByRole('button', { name: new RegExp(SEED.service) }).click();
    await page.getByRole('button', { name: /Atendimento Normal/ }).click();
    await page.getByRole('button', { name: /Gerar|Retirar|Emitir|Continuar/i }).last().click();
    // o nome é digitado no teclado virtual do totem
    for (const letter of 'ANA') await page.getByRole('button', { name: letter, exact: true }).click();
    await page.getByRole('button', { name: /Confirmar e Gerar/ }).click();

    await expect(page.getByText('Senha Gerada!')).toBeVisible();
    await expect(page.getByText(new RegExp(`^${SEED.prefix}\\d+`))).toBeVisible();

    const after = await waiting();
    expect(after.length).toBe(before + 1);
    expect(after.map((t) => String(t.ticket_number))).toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^${SEED.prefix}\\d+$`))]));
  });

  test('operador ocupa um guichê, chama a próxima senha, inicia e finaliza o atendimento', async ({ operadorPage: page, seed }) => {
    const api = adminApi();
    // garante ao menos uma senha na fila (as de execuções anteriores continuam lá)
    await api.post('/api/tickets', { service_id: seed.serviceId, unit_id: seed.unitId, customer_name: 'E2E OPERADOR' });

    await page.goto('/#/operator');
    await page.getByRole('combobox').first().click();
    await page.getByRole('option', { name: SEED.unit }).click();
    await page.getByRole('combobox').nth(1).click();
    await page.getByRole('option', { name: new RegExp(SEED.service) }).click();
    await page.getByText(SEED.rooms[0]).first().click();
    await expect(page.getByText('Pronto para Atender?')).toBeVisible();

    // chama a próxima: o back a marca como "called"
    const called = page.waitForResponse((r) => /\/api\/operator\/call-next$/.test(r.url()) && r.request().method() === 'POST');
    await page.getByRole('button', { name: /Chamar Próximo/ }).click();
    expect((await called).status()).toBe(200);
    await expect(page.getByText('Atendimento em Andamento')).toBeVisible();

    await page.getByRole('button', { name: 'Iniciar', exact: true }).click();
    await expect(page.getByText('Em Atendimento', { exact: false }).first()).toBeVisible();

    const finished = page.waitForResponse((r) => /\/api\/operator\/tickets\/\d+\/finish$/.test(r.url()));
    await page.getByRole('button', { name: /Finalizar Atendimento/ }).click();
    // o app pergunta o desfecho: seguir o fluxo normal (a outra opção é cancelar com motivo)
    await page.getByRole('button', { name: /Finalizar e passar para frente/ }).click();
    const finishRes = await finished;
    expect(finishRes.status()).toBe(200);

    // o back guarda o desfecho: a senha aparece como finalizada
    const ticketId = /tickets\/(\d+)\/finish/.exec(finishRes.url())![1];
    const ticket = await api.get(`/api/tickets/${ticketId}`);
    expect(ticket.status ?? ticket.ticket?.status).toBe('finished');
    await expect(page.getByText('Atendimento em Andamento')).toBeHidden();
  });
});
