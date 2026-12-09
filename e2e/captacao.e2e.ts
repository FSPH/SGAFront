import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { adminApi, TOKENS } from './support/api';
import { callSpecific, occupyRoom, startAndFinish } from './support/operador';
import { SEED } from './support/seed';
import {
  agendarViaApi, criarAgendaAtiva, desativarAgenda, doadorUnico, formatCpf, garantirConsentimentoGlobal, listarAgendamentos, redeUnica,
  simularTurnstile, statusDe, type AgendaE2E, type Donor,
} from './support/captacao';

/**
 * Captação: o doador agenda pela tela pública (sem login), a gestão faz check-in/cancela pela tela do dia e o acesso
 * ao módulo é negado a quem não tem perfil. Tudo contra a API e o Postgres reais; a agenda é preparada pela API
 * (consentimento global + agenda + regra + ativação) e desativada no final.
 */
test.describe.serial('captação: agendamento do doador e gestão', () => {
  let agenda: AgendaE2E;
  let consentVersion: string;
  const api = adminApi();
  /** Senha emitida no check-in (cenário 2); o operador a atende no cenário 3. */
  let senhaDoCheckin: { id: number; numero: string } | undefined;

  test.beforeAll(async () => {
    consentVersion = await garantirConsentimentoGlobal();
    agenda = await criarAgendaAtiva('ponta');
  });

  test.afterAll(async () => {
    if (agenda) await desativarAgenda(agenda.id);
  });

  const agendamentoDe = async (donor: Donor) => (await listarAgendamentos(agenda.id)).find((a) => a.donorName === donor.name);

  /** Abre a agenda pública, escolhe o único dia com vagas e o horário informado e segue para "Seus dados". */
  async function escolherHorario(page: Page, time: string) {
    // sai da página antes: trocar só o hash não remonta o fluxo (ficaria no comprovante da tentativa anterior)
    await page.goto('about:blank');
    await page.goto(`/#/agendar/${agenda.slug}`);
    await page.getByRole('group', { name: 'Dias disponíveis' }).getByRole('button', { name: /\d+ horários?$/ }).click();
    await page.getByRole('button', { name: new RegExp(`^${time}, `) }).click();
    await page.getByRole('button', { name: /Continuar/ }).click();
    await expect(page.getByRole('heading', { name: 'Seus dados' })).toBeVisible();
  }

  async function preencherDados(page: Page, donor: Donor) {
    await page.getByLabel('Nome completo').fill(donor.name);
    await page.getByLabel('E-mail').fill(donor.email);
    await page.getByLabel('Telefone').fill(donor.phone);
    await page.getByLabel('CPF').fill(formatCpf(donor.cpf));
    await page.getByRole('checkbox', { name: /Li e aceito o aviso de privacidade/ }).click();
  }

  test('cidadão agenda pela tela pública; o horário esgota (1 vaga) e a mesma pessoa não agenda 2x no dia', async ({ browser }) => {
    const donor = doadorUnico('Ponta');
    // contexto SEM login, com rede própria (o rate limit/teto por rede é por IP e todos os cenários vêm do mesmo)
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': redeUnica() } });
    await simularTurnstile(context);
    const page = await context.newPage();
    try {
      await escolherHorario(page, '09:00');
      await preencherDados(page, donor);
      await page.getByRole('button', { name: 'Confirmar agendamento' }).click();

      // comprovante: sem e-mail de confirmação (NOTIFY_ONLY), o horário já está reservado e o código aparece uma vez
      await expect(page.getByRole('heading', { name: 'Agendamento realizado' })).toBeVisible();
      await expect(page.getByText(agenda.name).first()).toBeVisible();
      await expect(page.getByText('Agendado', { exact: true })).toBeVisible();
      await expect(page.getByText(/às 09:00/).first()).toBeVisible();
      await expect(page.getByTestId('manage-token')).not.toBeEmpty();

      // o back gravou: AGENDADO, no horário escolhido, com os dados informados (CPF mascarado na listagem)
      const created = await agendamentoDe(donor);
      expect(created, 'agendamento gravado').toBeTruthy();
      expect(created.status).toBe('AGENDADO');
      expect(created.slotDate).toContain(agenda.date);
      expect(created.donorEmail).toBe(donor.email);
      expect(created.donorCpf).not.toContain(donor.cpf); // listagem não devolve o CPF inteiro
      const detail = await api.get(`/api/admin/captacao/agendamentos/${created.id}`);
      expect(detail.consentVersion).toBe(consentVersion);
      expect(detail.consentAt).toBeTruthy();

      // capacidade 1: o horário some da tela para o próximo cidadão
      await escolherHorario(page, '09:30');
      await expect(page.getByRole('button', { name: /^09:00, / })).toHaveCount(0);
      await page.getByRole('button', { name: 'Alterar' }).click();
      await expect(page.getByRole('button', { name: /^09:00, / })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^09:30, / })).toBeVisible();

      // mesma pessoa (mesmo CPF), outro horário no mesmo dia: recusada
      await page.getByRole('button', { name: /Continuar/ }).click();
      await preencherDados(page, { ...donor, name: `${donor.name} Segundo`, email: `outro.${donor.email}` });
      await page.getByRole('button', { name: 'Confirmar agendamento' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'Já existe um agendamento ativo seu para este dia' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Agendamento realizado' })).toHaveCount(0);
    } finally {
      await context.close();
    }

    // nada novo foi gravado para essa pessoa
    const doDoador = (await listarAgendamentos(agenda.id)).filter((a) => a.donorName.startsWith(donor.name));
    expect(doDoador).toHaveLength(1);

    // outra pessoa tentando o horário já ocupado: 409 SLOT_FULL (contrato da API que a tela traduz em "acabou de esgotar")
    const outra = await agendarViaApi(agenda.slug, '09:00', doadorUnico('Outra'), { date: agenda.date, consentVersion });
    expect(outra.status).toBe(409);
    expect(outra.body.code).toBe('SLOT_FULL');
  });

  test('gestão: check-in gera senha na fila; cancelar libera a vaga; presença em cancelado é recusada', async ({ adminPage: page }) => {
    const checkin = doadorUnico('Checkin');
    const cancelar = doadorUnico('Cancelar');
    const r1 = await agendarViaApi(agenda.slug, '10:00', checkin, { date: agenda.date, consentVersion });
    const r2 = await agendarViaApi(agenda.slug, '10:30', cancelar, { date: agenda.date, consentVersion });
    expect([r1.status, r2.status]).toEqual([201, 201]);
    expect(r1.body.appointment.status).toBe('AGENDADO');

    await page.goto('/#/captacao/atendimento');
    await expect(page.getByRole('heading', { name: 'Agendados do dia' })).toBeVisible();
    await page.getByLabel('Data', { exact: true }).fill(agenda.date);

    const buscar = async (donor: Donor) => {
      await page.getByLabel('Nome, CPF ou e-mail').fill(donor.name);
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      const row = page.getByRole('listitem').filter({ hasText: donor.name });
      await expect(row).toHaveCount(1);
      return row;
    };

    // ── check-in ──
    const rowCheckin = await buscar(checkin);
    await expect(rowCheckin.getByText('Agendado', { exact: true })).toBeVisible();
    await rowCheckin.getByRole('button', { name: `Fazer check-in de ${checkin.name}` }).click();
    const senhaDialog = page.getByRole('dialog', { name: 'Senha gerada' });
    await expect(senhaDialog).toBeVisible();
    const ticketNumber = (await senhaDialog.getByLabel(/^Senha /).getAttribute('aria-label'))!.replace('Senha ', '');
    expect(ticketNumber).toMatch(/^[A-Z]+\d+/);
    await senhaDialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(rowCheckin.getByText('Compareceu', { exact: true })).toBeVisible();

    // back: COMPARECEU e a senha está de fato na fila de chamada (prioritária de "Agendado")
    const gravado = await agendamentoDe(checkin);
    expect(gravado.status).toBe('COMPARECEU');
    const fila: any[] = await api.get('/api/tickets/waiting');
    const senha = fila.find((t) => String(t.ticket_number) === ticketNumber);
    expect(senha, `senha ${ticketNumber} na fila de espera`).toBeTruthy();
    expect(senha.is_priority ?? senha.isPriority).toBeTruthy();
    senhaDoCheckin = { id: senha.id, numero: ticketNumber };

    // ── cancelamento ──
    const rowCancel = await buscar(cancelar);
    await rowCancel.getByRole('button', { name: new RegExp(`^Detalhes do agendamento das 10:30 de ${cancelar.name}`) }).click();
    const detalhe = page.getByRole('dialog', { name: 'Agendamento' });
    await expect(detalhe.getByText(cancelar.email)).toBeVisible();
    await detalhe.getByRole('button', { name: 'Cancelar agendamento' }).click();
    await page.getByRole('button', { name: 'Sim, cancelar' }).click();
    await expect(page.getByText('Agendamento cancelado.')).toBeVisible();
    await page.getByRole('button', { name: 'Entendido' }).click();
    await expect(detalhe.getByText('Cancelado', { exact: true })).toBeVisible();

    const cancelado = await agendamentoDe(cancelar);
    expect(cancelado.status).toBe('CANCELADO');
    expect(cancelado.cancelledAt).toBeTruthy();

    // a vaga voltou: 10:30 disponível de novo na API pública
    const disp = await (await fetch(`${process.env.E2E_API_URL || 'http://localhost:3101'}/api/public/captacao/e/padrao/agendas/${agenda.slug}/disponibilidade?from=${agenda.date}&to=${agenda.date}`)).json();
    const slot1030 = disp.days.flatMap((d: any) => d.slots).find((s: any) => s.time === '10:30');
    expect(slot1030.remaining).toBe(1);

    // negativo: cancelado não recebe presença (409) e check-in repetido continua COMPARECEU sem 2ª senha
    await expect(api.patch(`/api/admin/captacao/agendamentos/${cancelado.id}/status`, { status: 'COMPARECEU' })).rejects.toThrow(/409/);
    const again = await api.patch(`/api/admin/captacao/agendamentos/${gravado.id}/status`, { status: 'COMPARECEU' });
    expect(String(again.ticket.ticketNumber)).toBe(ticketNumber);
  });

  test('operador chama e atende a senha gerada no check-in (a fila de chamada recebe o agendado)', async ({ operadorPage: page }) => {
    expect(senhaDoCheckin, 'o cenário anterior gerou a senha').toBeTruthy();
    await occupyRoom(page, SEED.rooms[0]);
    await callSpecific(page, senhaDoCheckin!.numero);
    const ticketId = await startAndFinish(page);
    expect(Number(ticketId)).toBe(senhaDoCheckin!.id);
    const ticket = await api.get(`/api/tickets/${ticketId}`);
    expect(ticket.status ?? ticket.ticket?.status).toBe('finished');
    // a senha saiu da fila de espera
    const fila: any[] = await api.get('/api/tickets/waiting');
    expect(fila.map((t) => t.id)).not.toContain(senhaDoCheckin!.id);
  });
});

test.describe('captação: segurança e privacidade', () => {
  test('quem não tem perfil da Captação recebe 403 nas rotas admin e a tela de atendimento o barra', async ({ operadorPage }) => {
    const alvos: [string, string, unknown?][] = [
      ['GET', '/api/admin/captacao/agendas'],
      ['GET', '/api/admin/captacao/agendamentos'],
      ['GET', '/api/admin/captacao/campanhas'],
      ['GET', '/api/admin/captacao/consent-config'],
      ['POST', '/api/admin/captacao/agendamentos/dia/busca', { q: 'maria' }],
      ['PATCH', '/api/admin/captacao/agendamentos/1/status', { status: 'COMPARECEU' }],
      ['POST', '/api/admin/captacao/agendamentos/1/cancelar'],
      ['POST', '/api/admin/captacao/agendas', { slug: 'x-y', name: 'X', unitId: 1, serviceId: 1, slotCapacity: 1 }],
    ];
    for (const [method, path, body] of alvos) {
      expect(await statusDe(TOKENS.operador, method, path, body), `${method} ${path} (operador)`).toBe(403);
    }
    // anônimo nem chega a ser autorizado
    expect(await statusDe(null, 'GET', '/api/admin/captacao/agendamentos')).toBe(401);
    // o admin (controle positivo) lê normalmente
    expect(await statusDe(TOKENS.admin, 'GET', '/api/admin/captacao/agendamentos')).toBe(200);

    await operadorPage.goto('/#/captacao/atendimento');
    await expect(operadorPage).not.toHaveURL(/#\/captacao\/atendimento/);
    await expect(operadorPage.getByRole('heading', { name: 'Agendados do dia' })).toHaveCount(0);
  });

  test('a página pública não expõe dados pessoais de outros agendamentos', async ({ browser }) => {
    const consentVersion = await garantirConsentimentoGlobal();
    const agenda = await criarAgendaAtiva('privacidade');
    const a = doadorUnico('Alfa');
    const b = doadorUnico('Beta');
    const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': redeUnica() } });
    try {
      const ra = await agendarViaApi(agenda.slug, '09:00', a, { date: agenda.date, consentVersion });
      const rb = await agendarViaApi(agenda.slug, '09:30', b, { date: agenda.date, consentVersion });
      expect([ra.status, rb.status]).toEqual([201, 201]);
      const tokenA: string = ra.body.manageToken;
      expect(tokenA).toBeTruthy();

      const pessoal = (d: Donor) => [d.name, d.email, d.cpf, formatCpf(d.cpf), d.phone];
      const page = await context.newPage();

      // vitrine e disponibilidade (API pública): nenhum dado de doador
      const base = `/api/public/captacao/e/padrao/agendas/${agenda.slug}`;
      const publicos = [
        await (await context.request.get(`${base}`)).text(),
        await (await context.request.get(`${base}/disponibilidade?from=${agenda.date}&to=${agenda.date}`)).text(),
        await (await context.request.get('/api/public/captacao/e/padrao/agendas')).text(),
      ].join('\n');
      for (const d of [a, b]) for (const v of pessoal(d)) expect(publicos).not.toContain(v);

      // a consulta pelo token devolve só o agendamento do portador, sem identificar ninguém
      const proprio = await context.request.get(`/api/public/captacao/agendamentos/${tokenA}`);
      expect(proprio.status()).toBe(200);
      const corpo = await proprio.text();
      expect(JSON.parse(corpo).appointment ?? JSON.parse(corpo)).toBeTruthy();
      for (const d of [a, b]) for (const v of pessoal(d)) expect(corpo).not.toContain(v);

      // não dá para enumerar: id numérico e token adulterado são 404, e a rota admin continua fechada ao anônimo
      expect((await context.request.get('/api/public/captacao/agendamentos/1')).status()).toBe(404);
      expect((await context.request.get(`/api/public/captacao/agendamentos/${tokenA.slice(0, -2)}xx`)).status()).toBe(404);
      expect((await context.request.get('/api/admin/captacao/agendas/' + agenda.id + '/agendamentos')).status()).toBe(401);

      // na tela: a consulta pelo token e a vitrine da agenda não mostram nome/e-mail/CPF de ninguém
      await page.goto(`/#/agendar/agendamento/${tokenA}`);
      await expect(page.getByText(agenda.name).first()).toBeVisible();
      await page.goto(`/#/agendar/${agenda.slug}`);
      await expect(page.getByRole('heading', { name: 'Escolha o dia' })).toBeVisible();
      const html = await page.content();
      for (const d of [a, b]) for (const v of pessoal(d)) expect(html).not.toContain(v);
    } finally {
      await context.close();
      await desativarAgenda(agenda.id);
    }
  });
});
