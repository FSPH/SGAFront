import type { BrowserContext } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { API_URL, adminApi } from './api';
import { SEED } from './seed';

/** Origem do front no E2E: a API só aceita POST público de origens de CAPTACAO_PUBLIC_ORIGINS (compose). */
export const FRONT_ORIGIN = 'http://localhost:5174';

/** Prefixo dos nomes criados pelos cenários da Captação: o global-setup limpa resíduos por ele. */
export const CAPTACAO_PREFIX = 'Agenda E2E';
export const CAMPANHA_PREFIX = 'Campanha E2E';

const NOTICE =
  'Aviso de privacidade E2E: os dados informados no agendamento são usados somente para organizar a doação de sangue, ' +
  'ficam protegidos conforme a LGPD e podem ser eliminados a pedido do titular. Este texto existe só nos testes.';

// ── dados de teste ──────────────────────────────────────────────────────────

/** CPF com dígitos verificadores válidos (aleatório, nunca todos iguais). */
export function cpfValido(): string {
  for (;;) {
    const base = Array.from({ length: 9 }, () => randomInt(0, 10));
    if (new Set(base).size === 1) continue;
    const dv = (digits: number[]) => {
      const sum = digits.reduce((acc, d, i) => acc + d * (digits.length + 1 - i), 0);
      const r = (sum * 10) % 11;
      return r === 10 ? 0 : r;
    };
    const d1 = dv(base);
    const d2 = dv([...base, d1]);
    return [...base, d1, d2].join('');
  }
}

export const formatCpf = (cpf: string) => `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;

/** Hoje (data local de São Paulo, o fuso das agendas do E2E) somado a `days` dias, como AAAA-MM-DD. */
export function dataEmDias(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Endereço de rede de teste único por chamada: a API confia no último valor de X-Forwarded-For (TRUST_PROXY_HOPS=1) e
 * usa a rede para o rate limit e o teto por rede, que de outro modo contariam todos os cenários (mesmo IP) juntos. */
export function redeUnica(): string {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`;
}

export type Donor = { name: string; email: string; phone: string; cpf: string };

/** Letras aleatórias (o nome do doador não aceita dígitos): torna o nome único sem depender de números. */
const letras = (n: number) => Array.from({ length: n }, () => String.fromCharCode(97 + randomInt(0, 26))).join('');

/** Doador único: nome só com letras (regra do back), e-mail e CPF novos. `tag` deve conter só letras. */
export function doadorUnico(tag: string): Donor {
  const sufixo = letras(8);
  return {
    name: `Doador ${tag} ${sufixo.charAt(0).toUpperCase()}${sufixo.slice(1)}`,
    email: `doador.${tag.toLowerCase()}.${sufixo}.${Date.now()}@example.com`,
    phone: '11987654321',
    cpf: cpfValido(),
  };
}

// ── preparação pela API real ────────────────────────────────────────────────

/** Garante o consentimento global (exigido para agenda ACTIVE). Idempotente: só grava se ainda não houver aviso válido. */
export async function garantirConsentimentoGlobal() {
  const api = adminApi();
  const cfg = await api.get('/api/admin/captacao/consent-config');
  if ((cfg.privacyNotice ?? '').trim().length >= 200) return cfg.consentVersion as string;
  const saved = await api.put('/api/admin/captacao/consent-config', {
    privacyNotice: NOTICE,
    healthConsentText: null,
    guardianConsentText: null,
    ifVersion: cfg.consentVersion ?? null,
  });
  return saved.consentVersion as string;
}

export type AgendaE2E = { id: number; slug: string; name: string; date: string; times: string[] };

/**
 * Cria e ATIVA uma agenda de teste: unidade/serviço do seed, 1 vaga por horário, janela 09:00-11:00 em blocos de 30 min
 * SOMENTE na data `date` (regra DATE, determinística: não depende do dia da semana nem de "hoje" já ter passado).
 * Confirmação NOTIFY_ONLY (sem SMTP no E2E): nasce AGENDADO, e-mail e telefone e CPF obrigatórios.
 */
export async function criarAgendaAtiva(tag: string, opts: { date?: string; slotCapacity?: number } = {}): Promise<AgendaE2E> {
  await garantirConsentimentoGlobal();
  const api = adminApi();
  const unit = (await api.get('/api/admin/units')).find((u: any) => u.name === SEED.unit);
  const service = (await api.get('/api/admin/services')).find((s: any) => s.name === SEED.service);
  const stamp = Date.now();
  const date = opts.date ?? dataEmDias(3);
  const agenda = await api.post('/api/admin/captacao/agendas', {
    slug: `e2e-${tag.toLowerCase()}-${stamp}`,
    name: `${CAPTACAO_PREFIX} ${tag} ${stamp}`,
    unitId: unit.id,
    serviceId: service.id,
    slotCapacity: opts.slotCapacity ?? 1,
    maxAdvanceDays: 30,
    donorEmailMode: 'REQUIRED',
    confirmationMode: 'NOTIFY_ONLY',
    requiredFields: { phone: 'REQUIRED', cpf: 'REQUIRED' },
  });
  await api.put(`/api/admin/captacao/agendas/${agenda.id}/regras`, {
    regras: [{ kind: 'DATE', date, startTime: '09:00', endTime: '11:00', slotIntervalMinutes: 30 }],
  });
  await api.put(`/api/admin/captacao/agendas/${agenda.id}`, { status: 'ACTIVE' });
  return { id: agenda.id, slug: agenda.slug, name: agenda.name, date, times: ['09:00', '09:30', '10:00', '10:30'] };
}

/** Desativa a agenda de teste (agenda com agendamentos não pode ser excluída): sai da vitrine pública. */
export async function desativarAgenda(id: number) {
  await adminApi().put(`/api/admin/captacao/agendas/${id}`, { status: 'INACTIVE' }).catch(() => undefined);
}

type PublicResult = { status: number; body: any };

/** POST público de agendamento (o que o site faz), com rede própria. Não lança: devolve status e corpo. */
export async function agendarViaApi(slug: string, time: string, donor: Donor, opts: { date: string; rede?: string; consentVersion: string }): Promise<PublicResult> {
  const avail = await fetch(`${API_URL}/api/public/captacao/e/padrao/agendas/${slug}/disponibilidade?from=${opts.date}&to=${opts.date}`).then((r) => r.json());
  const slot = avail.days.flatMap((d: any) => d.slots).find((s: any) => s.time === time);
  if (!slot) throw new Error(`horário ${time} indisponível em ${opts.date}: ${JSON.stringify(avail)}`);
  const res = await fetch(`${API_URL}/api/public/captacao/e/padrao/agendas/${slug}/agendamentos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: FRONT_ORIGIN, 'x-forwarded-for': opts.rede ?? redeUnica() },
    body: JSON.stringify({
      slotStart: slot.start,
      donor,
      consent: true,
      consentVersion: opts.consentVersion,
    }),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** Agendamentos da agenda pela API admin. */
export async function listarAgendamentos(agendaId: number): Promise<any[]> {
  const page = await adminApi().get(`/api/admin/captacao/agendas/${agendaId}/agendamentos?limit=100`);
  return page.items;
}

/** Resíduos de execuções anteriores (inclusive interrompidas): agendas de teste ativas saem do ar e campanhas de teste são removidas. */
export async function limparResiduosCaptacao() {
  const api = adminApi();
  for (const a of (await api.get('/api/admin/captacao/agendas')) as any[]) {
    if (!String(a.name).startsWith(CAPTACAO_PREFIX)) continue;
    await api.delete(`/api/admin/captacao/agendas/${a.id}`, {}).catch(() => api.put(`/api/admin/captacao/agendas/${a.id}`, { status: 'INACTIVE' }).catch(() => undefined));
  }
  const campanhas = await api.get('/api/admin/captacao/campanhas?limit=100&q=Campanha%20E2E').catch(() => null);
  for (const c of (campanhas?.items ?? []) as any[]) {
    if (!String(c.name).startsWith(CAMPANHA_PREFIX)) continue;
    const detalhe = await api.get(`/api/admin/captacao/campanhas/${c.id}`).catch(() => null);
    for (const a of (detalhe?.agendas ?? []) as any[]) await api.delete(`/api/admin/captacao/campanhas/${c.id}/agendas/${a.id}`, {}).catch(() => undefined);
    await api.delete(`/api/admin/captacao/campanhas/${c.id}`, {}).catch(() => api.patch(`/api/admin/captacao/campanhas/${c.id}/status`, { status: 'CANCELLED' }).catch(() => undefined));
  }
}

/** Status HTTP de uma chamada à API com o token dado (sem token = anônimo). Não lança: serve para checar 401/403/404. */
export async function statusDe(token: string | null, method: string, path: string, body?: unknown): Promise<number> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { cookie: `auth_token=${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await res.arrayBuffer();
  return res.status;
}

/**
 * O front do doador carrega o Cloudflare Turnstile (VITE_TURNSTILE_SITEKEY no .env) de challenges.cloudflare.com: rede real
 * não entra no E2E. Esta troca entrega um `window.turnstile` que devolve o token de imediato (de novo a cada reset); a API do
 * E2E roda com CAPTACAO_CAPTCHA_DISABLED=true e por isso aceita qualquer token.
 */
export async function simularTurnstile(context: BrowserContext) {
  await context.route(/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.turnstile = {
        render(el, opts) { setTimeout(() => opts.callback('e2e-captcha-token'), 0); window.__tsOpts = opts; return 'e2e-widget'; },
        reset() { setTimeout(() => window.__tsOpts && window.__tsOpts.callback('e2e-captcha-token'), 0); },
        remove() {},
      };`,
    }),
  );
}
