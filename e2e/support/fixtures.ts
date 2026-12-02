import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { TOKENS, adminApi } from './api';
import { SEED } from './seed';

/** Autentica o contexto como um usuário do barramento falso (cookie auth_token, o mesmo que o SSO real entrega). */
async function loginAs(context: BrowserContext, token: string) {
  await context.addCookies([{ name: 'auth_token', value: token, domain: 'localhost', path: '/' }]);
}

type Base = { id: number; unitId: number; serviceId: number; roomIds: number[] };

export const test = base.extend<{
  adminPage: Page;
  operadorPage: Page;
  seed: Base;
}>({
  adminPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    await loginAs(context, TOKENS.admin);
    await use(await context.newPage());
    await context.close();
  },
  operadorPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    await loginAs(context, TOKENS.operador);
    await use(await context.newPage());
    await context.close();
  },
  /** Ids dos dados-base criados no global-setup. */
  seed: async ({}, use) => {
    const api = adminApi();
    const unit = (await api.get('/api/admin/units')).find((u: any) => u.name === SEED.unit);
    const service = (await api.get('/api/admin/services')).find((s: any) => s.name === SEED.service);
    const rooms = (await api.get('/api/admin/rooms')).filter((r: any) => SEED.rooms.includes(r.name));
    await use({ id: 0, unitId: unit.id, serviceId: service.id, roomIds: rooms.map((r: any) => r.id) });
  },
});

export { expect };
