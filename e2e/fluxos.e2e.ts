import { test, expect } from './support/fixtures';
import { adminApi } from './support/api';
import { SEED } from './support/seed';

test.describe('admin: fluxos de atendimento', () => {
  test('cria um fluxo e depois adiciona uma sala a uma etapa SEM recriar o fluxo', async ({ adminPage: page, seed }) => {
    const name = `Fluxo E2E ${Date.now()}`;
    const stepName = 'Triagem E2E';
    const api = adminApi();

    await page.goto('/#/admin');
    await page.getByRole('tab', { name: /Fluxos/i }).click();

    // ── cria o fluxo pela tela ──
    await page.getByRole('button', { name: 'Novo Fluxo' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome do fluxo').fill(name);
    await dialog.getByRole('combobox', { name: /Serviço/ }).click();
    await page.getByRole('option', { name: new RegExp(SEED.service) }).click();

    await dialog.getByRole('button', { name: 'Adicionar primeira etapa' }).click();
    await dialog.getByLabel('Nome da etapa').fill(stepName);
    await dialog.getByRole('checkbox', { name: new RegExp(SEED.rooms[0]) }).click();
    await dialog.getByRole('listitem').getByRole('button', { name: 'Adicionar etapa' }).click(); // o do cabeçalho fica desabilitado durante a edição
    await expect(dialog.getByText('Falta:')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Criar fluxo' }).click();
    await expect(dialog).toBeHidden();

    // ── confere no banco (via API) e guarda o id da etapa ──
    const created = (await api.get('/api/workflows')).find((w: any) => w.name === name);
    expect(created, 'fluxo criado').toBeTruthy();
    expect(created.steps).toHaveLength(1);
    const stepId = created.steps[0].id;
    expect(created.steps[0].rooms.map((r: any) => r.id)).toEqual([seed.roomIds[0]]);

    // ── edição granular direto no cartão: adiciona a 2ª sala ──
    const card = page.locator('div.overflow-hidden', { has: page.getByRole('heading', { name }) }).last(); // o cartão do fluxo
    await card.getByRole('button', { name: `Editar etapa ${stepName}` }).click();
    const stepDialog = page.getByRole('dialog');
    await stepDialog.getByRole('checkbox', { name: new RegExp(SEED.rooms[1]) }).click();
    await stepDialog.getByRole('button', { name: 'Salvar etapa' }).click();
    await expect(stepDialog).toBeHidden();

    const after = (await api.get('/api/workflows')).find((w: any) => w.name === name);
    expect(after.steps).toHaveLength(1);
    expect(after.steps[0].id, 'a etapa não foi recriada').toBe(stepId);
    expect(after.steps[0].rooms.map((r: any) => r.id).sort()).toEqual([...seed.roomIds].sort());

    // limpeza: o fluxo de teste não deve poluir os próximos cenários
    await api.delete(`/api/workflows/${created.id}`);
  });

  test('operador não consegue alterar etapa de fluxo pela API (403)', async ({ seed }) => {
    const { apiAs, TOKENS } = await import('./support/api');
    const api = apiAs(TOKENS.operador);
    await expect(api.patch('/api/workflows/1/steps/1', { name: 'x' })).rejects.toThrow(/403/);
    expect(seed.unitId).toBeGreaterThan(0);
  });
});
