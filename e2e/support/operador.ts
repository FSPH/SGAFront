import { expect, type Page } from '@playwright/test';
import { SEED } from './seed';

/** Operador escolhe unidade, serviço e guichê na tela /operator e fica pronto para atender. */
export async function occupyRoom(page: Page, roomName: string, serviceName: string = SEED.service) {
  await page.goto('/#/operator');
  await page.getByRole('combobox').first().click();
  await page.getByRole('option', { name: SEED.unit }).click();
  await page.getByRole('combobox').nth(1).click();
  await page.getByRole('option', { name: new RegExp(serviceName) }).click();
  await page.getByText(roomName).first().click();
  await expect(page.getByText('Pronto para Atender?').or(page.getByText('Atendimento em Andamento'))).toBeVisible();
}

/** Chama uma senha específica pelo botão da fila (e não a "próxima"): o teste não depende do que já estava na fila. */
export async function callSpecific(page: Page, ticketNumber: string) {
  await page.getByRole('button', { name: `Chamar senha ${ticketNumber}` }).click();
  await expect(page.getByText('Atendimento em Andamento')).toBeVisible();
}

/** Inicia e finaliza o atendimento em curso seguindo o fluxo normal (deixa o guichê livre para o próximo cenário). */
export async function startAndFinish(page: Page) {
  await page.getByRole('button', { name: 'Iniciar', exact: true }).click();
  await expect(page.getByText('Em Atendimento', { exact: false }).first()).toBeVisible();
  const finished = page.waitForResponse((r) => /\/api\/operator\/tickets\/\d+\/finish$/.test(r.url()));
  await page.getByRole('button', { name: /Finalizar Atendimento/ }).click();
  await page.getByRole('button', { name: /Finalizar e passar para frente/ }).click();
  const res = await finished;
  expect(res.status()).toBe(200);
  return /tickets\/(\d+)\/finish/.exec(res.url())![1];
}
