import { test, expect } from './support/fixtures';
import { adminApi, API_URL } from './support/api';

/**
 * Página de agendamento (Captação): a gestão edita o título pela tela, salva e a página pública /agendar passa a
 * mostrá-lo. Tudo contra a API e o Postgres reais; o título original é restaurado ao final.
 */
test.describe.serial('captação: página de agendamento', () => {
  const publicPage = async () => (await fetch(`${API_URL}/api/public/captacao/e/padrao/pagina`)).json() as Promise<{ title: string; published: boolean }>;

  test('gestão altera o título pela tela e a página pública reflete', async ({ adminPage: page }) => {
    const original = (await adminApi().get('/api/admin/captacao/pagina')).title as string;
    const novo = `Agende E2E ${Date.now()}`.slice(0, 60);

    await page.goto('/#/captacao/pagina');
    await expect(page.getByRole('heading', { name: 'Página de agendamento' })).toBeVisible();
    try {
      await page.getByLabel('Título da página *').fill(novo);
      await expect(page.getByText('Há alterações não salvas.')).toBeVisible();
      await page.getByRole('button', { name: 'Salvar alterações' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Alterações salvas.' })).toBeVisible();

      expect((await publicPage()).title).toBe(novo);

      // a tela pública (sem login) usa o título configurado
      const visitor = await page.context().browser()!.newContext();
      const pub = await visitor.newPage();
      await pub.goto('/#/agendar');
      await expect(pub.getByRole('heading', { name: novo })).toBeVisible();
      await visitor.close();
    } finally {
      await page.getByLabel('Título da página *').fill(original);
      await page.getByRole('button', { name: 'Salvar alterações' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Alterações salvas.' })).toBeVisible();
    }
  });

  test('"Tirar do ar" esconde as agendas da página pública e "Colocar no ar" volta', async ({ adminPage: page }) => {
    await page.goto('/#/captacao/pagina');
    const salvar = async () => {
      await page.getByRole('button', { name: 'Salvar alterações' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Alterações salvas.' }).last()).toBeVisible();
    };
    const estavaNoAr = (await publicPage()).published;
    try {
      await page.getByRole('button', { name: estavaNoAr ? 'Tirar do ar' : 'Colocar no ar' }).click();
      await salvar();
      expect((await publicPage()).published).toBe(!estavaNoAr);
    } finally {
      if ((await publicPage()).published !== estavaNoAr) {
        await page.getByRole('button', { name: estavaNoAr ? 'Colocar no ar' : 'Tirar do ar' }).click();
        await salvar();
      }
    }
    expect((await publicPage()).published).toBe(estavaNoAr);
  });

  test('operador (sem perfil de gestão) não altera a página pela API (403)', async () => {
    const { apiAs, TOKENS } = await import('./support/api');
    await expect(apiAs(TOKENS.operador).put('/api/admin/captacao/pagina', {})).rejects.toThrow(/403/);
  });
});
