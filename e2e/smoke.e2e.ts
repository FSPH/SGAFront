import { test, expect } from './support/fixtures';

test.describe('smoke: stack real no ar', () => {
  test('admin autenticado abre o painel administrativo', async ({ adminPage }) => {
    const failedApi: string[] = [];
    adminPage.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) failedApi.push(`${r.status()} ${r.url()}`); });

    await adminPage.goto('/#/admin');
    await expect(adminPage).toHaveURL(/#\/admin/);
    // a barra lateral lista as áreas do painel (a rota /admin redireciona para a primeira)
    await expect(adminPage.getByRole('link', { name: /Fluxos de atendimento/i }).first()).toBeVisible();
    expect(failedApi).toEqual([]);
  });

  test('operador sem perfil de administrador é barrado em /admin', async ({ operadorPage }) => {
    await operadorPage.goto('/#/admin');
    await expect(operadorPage).toHaveURL(/#\/403|#\/quick-access|#\/operator/);
  });
});
