import { test, expect } from './support/fixtures';
import { adminApi } from './support/api';
import { SEED } from './support/seed';

test.describe('admin: fluxos de atendimento', () => {
  test('cria um fluxo pelo painel lateral e depois adiciona uma sala a uma etapa', async ({ adminPage: page, seed }) => {
    const name = `Fluxo E2E ${Date.now()}`;
    const stepName = 'Triagem E2E';
    const api = adminApi();

    await page.goto('/#/admin/fluxos');
    await expect(page.getByRole('heading', { name: 'Fluxos de atendimento' })).toBeVisible();

    // ── cria o fluxo pelo painel lateral ──
    await page.getByRole('button', { name: 'Novo fluxo' }).click();
    const form = page.getByRole('form', { name: 'Novo fluxo' });
    await form.getByLabel('Nome do fluxo').fill(name);
    const serviceSelect = form.getByLabel('Serviço vinculado');
    const serviceValue = await serviceSelect.locator('option', { hasText: SEED.service }).first().getAttribute('value');
    await serviceSelect.selectOption(serviceValue as string);

    await form.getByRole('button', { name: 'Adicionar etapa' }).click();
    await form.getByLabel('Nome da etapa').fill(stepName);
    await form.getByRole('checkbox', { name: new RegExp(SEED.rooms[0]) }).click();
    await form.getByRole('listitem').getByRole('button', { name: 'Adicionar etapa' }).click(); // o do rodapé da lista fica desabilitado durante a edição
    await expect(form.getByText(/Para salvar falta/)).toHaveCount(0);
    await form.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Fluxo salvo.')).toBeVisible();

    // ── confere no banco (via API) ──
    const created = (await api.get('/api/workflows')).find((w: any) => w.name === name);
    expect(created, 'fluxo criado').toBeTruthy();
    expect(created.steps).toHaveLength(1);
    expect(created.steps[0].rooms.map((r: any) => r.id)).toEqual([seed.roomIds[0]]);

    // ── edita: abre o fluxo, adiciona a 2ª sala à etapa e salva ──
    await page.getByRole('button', { name: `Abrir fluxo ${name}` }).click();
    const edit = page.getByRole('form', { name: 'Editar fluxo' });
    await edit.getByRole('button', { name: `Editar etapa ${stepName}` }).click();
    await edit.getByRole('checkbox', { name: new RegExp(SEED.rooms[1]) }).click();
    await edit.getByRole('button', { name: 'Concluir edição' }).click();
    await edit.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Fluxo salvo.')).toBeVisible();

    const after = (await api.get('/api/workflows')).find((w: any) => w.name === name);
    expect(after.steps).toHaveLength(1);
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
