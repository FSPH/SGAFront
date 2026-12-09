import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { adminApi, API_URL } from './support/api';
import { CAMPANHA_PREFIX, criarAgendaAtiva, dataEmDias, desativarAgenda } from './support/captacao';
import { SEED } from './support/seed';

/**
 * Campanhas: o gestor cria a campanha pelo assistente de 8 etapas (nasce em rascunho), confere na listagem, ativa, vincula uma
 * agenda (a vitrine pública passa a mostrar a campanha) e encerra (a agenda sai do ar). Preparação e conferência pela API real.
 */

type Dados = { name: string; slug: string; code: string; start: string; end: string };

function dadosUnicos(): Dados {
  const stamp = Date.now();
  return {
    name: `${CAMPANHA_PREFIX} ${stamp}`,
    slug: `campanha-e2e-${stamp}`,
    code: `E2E-${stamp.toString(36).toUpperCase()}`.slice(0, 20),
    start: dataEmDias(0),
    end: dataEmDias(30),
  };
}

const proximo = (page: Page) => page.getByRole('button', { name: /Avançar/ }).click();
const etapa = (page: Page, n: number, titulo: string) => expect(page.getByText(`Etapa ${n} de 8: ${titulo}`)).toBeVisible();

async function escolher(page: Page, combo: string, opcao: string | RegExp) {
  await page.getByRole('combobox', { name: combo, exact: true }).click();
  await page.getByRole('option', { name: opcao }).click();
}

/** Id do tipo de ação semeado "Mutirão" (a campanha aponta para o tipo por actionTypeId). */
const tipoMutiraoId = async (api: ReturnType<typeof adminApi>): Promise<number> =>
  ((await api.get('/api/admin/captacao/tipos-acao')).items as any[]).find((t) => t.nome === 'Mutirão').id;

/** Percorre as etapas 1 a 7 só com os obrigatórios e para na revisão (etapa 8). */
async function preencherAteRevisao(page: Page, d: Dados, opts: { metaO?: string } = {}) {
  await page.goto('about:blank'); // só trocar o hash não remonta o assistente
  await page.goto('/#/captacao/campanhas/nova');
  await etapa(page, 1, 'Identificação');
  await page.getByLabel(/^Nome da campanha/).fill(d.name);
  await page.getByLabel(/^Identificador/).fill(d.slug); // o slug e o código são sugeridos do nome; aqui são fixados
  await page.getByLabel(/^Código da campanha/).fill(d.code);
  await page.getByRole('radio', { name: 'Mutirão' }).click();
  await proximo(page);

  await etapa(page, 2, 'Período e inscrição');
  await page.getByLabel(/^Início/).fill(d.start);
  await page.getByLabel(/^Fim/).fill(d.end);
  await proximo(page);

  await etapa(page, 3, 'Local');
  await escolher(page, 'Unidade *', SEED.unit);
  await escolher(page, 'Serviço da unidade *', SEED.service);
  await proximo(page);

  await etapa(page, 4, 'Metas');
  await page.getByLabel(/Meta de participantes/).fill('50');
  if (opts.metaO) {
    // meta personalizada "Tipo sanguíneo" com uma opção O- (substitui o antigo campo fixo por tipo sanguíneo)
    await page.getByRole('button', { name: /Criar meta/ }).click();
    await page.getByLabel('Nome do campo').fill('Tipo sanguíneo');
    await page.getByLabel('Nome da opção 1').fill('O-');
    await page.getByLabel('Meta de O-').fill(opts.metaO);
  }
  await proximo(page);

  await etapa(page, 5, 'Público');
  await proximo(page);
  await etapa(page, 6, 'Divulgação');
  await proximo(page);
  await etapa(page, 7, 'Orçamento e notas');
  await proximo(page);
  await etapa(page, 8, 'Revisão');
}

const campanhaPorNome = async (name: string) =>
  ((await adminApi().get(`/api/admin/captacao/campanhas?limit=100&q=${encodeURIComponent(name)}`)).items as any[]).find((c) => c.name === name);

/** Tira a campanha do caminho no fim do cenário (desvincula agendas e tenta excluir; se não der, cancela). */
async function limpar(id: number | undefined) {
  if (!id) return;
  const api = adminApi();
  const detalhe = await api.get(`/api/admin/captacao/campanhas/${id}`).catch(() => null);
  for (const a of (detalhe?.agendas ?? []) as any[]) await api.delete(`/api/admin/captacao/campanhas/${id}/agendas/${a.id}`, {}).catch(() => undefined);
  await api.delete(`/api/admin/captacao/campanhas/${id}`, {}).catch(() => api.patch(`/api/admin/captacao/campanhas/${id}/status`, { status: 'CANCELLED' }).catch(() => undefined));
}

test.describe('campanhas', () => {
  test('cria pelo assistente (rascunho), confere na listagem, ativa, vincula agenda e encerra', async ({ adminPage: page }) => {
    const d = dadosUnicos();
    const api = adminApi();
    let campanhaId: number | undefined;
    let agendaId: number | undefined;
    try {
      // meta personalizada preenchida de propósito neste teste; o caso sem metas tem teste próprio abaixo
      await preencherAteRevisao(page, d, { metaO: '5' });

      // revisão: resumo do que foi digitado e o aviso de que nasce como rascunho
      await expect(page.getByText(/criada como/)).toContainText('rascunho');
      const identificacao = page.getByRole('region', { name: 'Identificação' });
      await expect(identificacao.getByText(d.name)).toBeVisible();
      await expect(identificacao.getByText(d.code)).toBeVisible();
      await expect(page.getByRole('region', { name: 'Local' }).getByText(SEED.unit)).toBeVisible();

      await page.getByRole('button', { name: /Criar campanha/ }).click();
      await expect(page.getByText('Campanha criada')).toBeVisible();
      await page.getByRole('button', { name: 'Entendido' }).click();

      // a tela segue para a gestão da campanha, em rascunho
      await expect(page).toHaveURL(/#\/captacao\/campanhas\/\d+$/);
      await expect(page.getByRole('heading', { name: new RegExp(d.name) })).toBeVisible();
      await expect(page.getByRole('heading', { name: new RegExp(d.name) }).getByText('Rascunho')).toBeVisible();

      // back: gravada como DRAFT, com os dados do assistente
      const criada = await campanhaPorNome(d.name);
      expect(criada, 'campanha gravada').toBeTruthy();
      campanhaId = criada.id;
      expect(criada).toMatchObject({
        status: 'DRAFT', slug: d.slug, campaignCode: d.code, actionTypeName: 'Mutirão', startsOn: d.start, endsOn: d.end, goalDonors: 50,
      });
      expect(`${campanhaId}`).toBe(/campanhas\/(\d+)$/.exec(page.url())![1]);

      // listagem: o cartão aparece (busca por nome) com a situação Rascunho
      await page.goto('/#/captacao/campanhas');
      await page.getByLabel('Buscar por nome ou código').fill(d.name);
      const cartao = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: d.name }) });
      await expect(cartao).toHaveCount(1);
      await expect(cartao.getByText('Rascunho')).toBeVisible();
      await expect(cartao.getByText(d.code)).toBeVisible();
      await cartao.getByRole('button', { name: `Gerenciar campanha ${d.name}` }).click();

      // ativar pela tela
      await page.getByRole('button', { name: 'Ativar', exact: true }).click();
      await page.getByRole('button', { name: 'Sim, ativar' }).click();
      await expect(page.getByText('Status atualizado')).toBeVisible();
      await page.getByRole('button', { name: 'Entendido' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(d.name) }).getByText('Ativa')).toBeVisible();
      expect((await campanhaPorNome(d.name)).status).toBe('ACTIVE');

      // vincula uma agenda ativa da mesma unidade/serviço: a vitrine do doador passa a mostrar a campanha
      const agenda = await criarAgendaAtiva('campanha');
      agendaId = agenda.id;
      await api.put(`/api/admin/captacao/campanhas/${campanhaId}/agendas/${agenda.id}`, {});
      const doador = await browserPublic(page, agenda.slug);
      expect(doador.campaignName).toBe(d.name);

      // encerrar pela tela: ação definitiva, as agendas saem do ar
      await page.goto(`/#/captacao/campanhas/${campanhaId}`);
      await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
      await page.getByRole('button', { name: 'Sim, encerrar' }).click();
      await expect(page.getByText('Status atualizado')).toBeVisible();
      await page.getByRole('button', { name: 'Entendido' }).click();
      await expect(page.getByRole('heading', { name: new RegExp(d.name) }).getByText('Encerrada')).toBeVisible();
      expect((await campanhaPorNome(d.name)).status).toBe('ENDED');
      // terminal: nem "Ativar" nem "Retomar" voltam, e a agenda da campanha não é mais oferecida ao público
      await expect(page.getByRole('button', { name: /^(Ativar|Retomar)$/ })).toHaveCount(0);
      expect((await fetch(`${API_URL}/api/public/captacao/e/padrao/agendas/${agenda.slug}`)).status).toBe(404);
    } finally {
      await limpar(campanhaId);
      if (agendaId) await desativarAgenda(agendaId);
    }
  });

  test('exclui pela tela uma campanha em rascunho sem agendas', async ({ adminPage: page }) => {
    const d = dadosUnicos();
    const api = adminApi();
    const unit = (await api.get('/api/admin/units')).find((u: any) => u.name === SEED.unit);
    const service = (await api.get('/api/admin/services')).find((s: any) => s.name === SEED.service);
    const criada = await api.post('/api/admin/captacao/campanhas', {
      name: d.name, slug: d.slug, campaignCode: d.code, actionTypeId: await tipoMutiraoId(api), startsOn: d.start, endsOn: d.end,
      timezone: 'America/Sao_Paulo', unitId: unit.id, serviceId: service.id, locationType: 'UNIDADE_FIXA', goalDonors: 10,
    });
    try {
      await page.goto(`/#/captacao/campanhas/${criada.id}`);
      await expect(page.getByRole('heading', { name: new RegExp(d.name) })).toBeVisible();
      await page.getByRole('button', { name: `Excluir campanha ${d.name}` }).click();
      await page.getByRole('button', { name: 'Sim, Excluir' }).click();
      // volta para a lista e a campanha some do banco
      await expect(page).toHaveURL(/#\/captacao\/campanhas$/);
      expect(await campanhaPorNome(d.name)).toBeUndefined();
    } finally {
      await limpar(criada.id);
    }
  });

  // Regressão: o assistente SEMPRE envia goalByBloodType: null sem meta por tipo sanguíneo (caso comum). O back gravava
  // Prisma.JsonNull (JSON null), que a CHECK da coluna recusa => 500 (P2039). Corrigido com Prisma.DbNull (SQL NULL).
  test('criar campanha SEM meta por tipo sanguíneo (caso comum) funciona', async ({ adminPage: page }) => {
    const d = dadosUnicos();
    let id: number | undefined;
    try {
      await preencherAteRevisao(page, d);
      await page.getByRole('button', { name: /Criar campanha/ }).click();
      await expect(page.getByText('Campanha criada')).toBeVisible();
    } finally {
      id = (await campanhaPorNome(d.name))?.id;
      await limpar(id);
    }
  });

  test('assistente: valida a etapa localmente e o código repetido volta à etapa de identificação', async ({ adminPage: page }) => {
    const existente = dadosUnicos();
    const outro = { ...dadosUnicos(), name: `${CAMPANHA_PREFIX} repetida ${Date.now()}`, slug: `campanha-e2e-rep-${Date.now()}` };
    const api = adminApi();
    const unit = (await api.get('/api/admin/units')).find((u: any) => u.name === SEED.unit);
    const service = (await api.get('/api/admin/services')).find((s: any) => s.name === SEED.service);
    const base = await api.post('/api/admin/captacao/campanhas', {
      name: existente.name, slug: existente.slug, campaignCode: existente.code, actionTypeId: await tipoMutiraoId(api), startsOn: existente.start, endsOn: existente.end,
      timezone: 'America/Sao_Paulo', unitId: unit.id, serviceId: service.id, locationType: 'UNIDADE_FIXA', goalDonors: 10,
    });
    try {
      // etapa 1 vazia: erros no lugar e a tela não avança
      await page.goto('/#/captacao/campanhas/nova');
      await etapa(page, 1, 'Identificação');
      await proximo(page);
      await expect(page.getByText('Entre 2 e 150 caracteres')).toBeVisible();
      await expect(page.getByText('Selecione o tipo de ação', { exact: true })).toBeVisible();
      await etapa(page, 1, 'Identificação');

      // etapa 2: fim antes do início não avança
      await page.getByLabel(/^Nome da campanha/).fill(outro.name);
      await page.getByRole('radio', { name: 'Mutirão' }).click();
      await proximo(page);
      await etapa(page, 2, 'Período e inscrição');
      await page.getByLabel(/^Início/).fill(dataEmDias(10));
      await page.getByLabel(/^Fim/).fill(dataEmDias(5));
      await proximo(page);
      await expect(page.getByText('O fim deve ser igual ou posterior ao início')).toBeVisible();
      await etapa(page, 2, 'Período e inscrição');

      // novo preenchimento completo, mas com o CÓDIGO de uma campanha que já existe: o servidor recusa (409) e a tela volta à etapa 1
      await preencherAteRevisao(page, { ...outro, code: existente.code, start: dataEmDias(0), end: dataEmDias(30) }, { metaO: '5' });
      await page.getByRole('button', { name: /Criar campanha/ }).click();
      await etapa(page, 1, 'Identificação');
      await expect(page.getByText('Em uso')).toBeVisible();
      await expect(page.getByRole('alert').filter({ hasText: 'Revise os campos destacados' })).toBeVisible();
      expect(await campanhaPorNome(outro.name), 'nada foi criado').toBeUndefined();
    } finally {
      await limpar(base.id);
      await limpar((await campanhaPorNome(outro.name))?.id);
    }
  });
});

/** Abre a vitrine pública da agenda (sem login) e devolve o nome da campanha exibido, se houver. */
async function browserPublic(page: Page, slug: string): Promise<{ campaignName: string | null }> {
  const context = await page.context().browser()!.newContext();
  try {
    const publica = await context.newPage();
    await publica.goto(`/#/agendar/${slug}`);
    const secao = publica.getByRole('region', { name: 'Campanha' });
    await expect(publica.getByRole('heading', { name: 'Escolha o dia' })).toBeVisible();
    const visivel = await secao.isVisible();
    return { campaignName: visivel ? (await secao.locator('p').first().textContent()) : null };
  } finally {
    await context.close();
  }
}
