/**
 * Empresa (tenant) das páginas PÚBLICAS: o back resolve a empresa pelo slug na URL (`/api/public/captacao/e/:empresa/...`) e exige
 * `?empresa=<slug>` na lista pública de painéis. Sem login não há usuário de onde tirar a empresa, então o slug vem, em ordem:
 *   1. do argumento explícito (ex.: segmento de rota, resposta do link curto);
 *   2. da query `?empresa=` (no hash do HashRouter ou na URL crua);
 *   3. da empresa já escolhida nesta aba (sessionStorage), para a navegação interna não perder o slug;
 *   4. de VITE_EMPRESA_PADRAO (default `padrao`).
 * Slug inválido é ignorado (nunca vai para a URL da API).
 */
export const EMPRESA_QUERY_PARAM = "empresa";
export const EMPRESA_PADRAO_FALLBACK = "padrao";
const STORE_KEY = "sga_empresa";

/** Mesmo formato dos slugs do back: minúsculas, dígitos e hífen. */
export const EMPRESA_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;

export const normalizeEmpresaSlug = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return EMPRESA_SLUG_RE.test(s) ? s : null;
};

/** Empresa padrão do build (VITE_EMPRESA_PADRAO), validada; cai em `padrao`. */
export const empresaPadrao = (): string => normalizeEmpresaSlug(import.meta.env.VITE_EMPRESA_PADRAO) ?? EMPRESA_PADRAO_FALLBACK;

/** `?empresa=` da URL atual: primeiro a query dentro do hash (`#/agendar?empresa=x`), depois a da URL crua. */
export function empresaFromLocation(loc: Pick<Location, "hash" | "search"> = window.location): string | null {
  const hashQuery = loc.hash.includes("?") ? loc.hash.slice(loc.hash.indexOf("?") + 1) : "";
  for (const raw of [hashQuery, loc.search]) {
    const slug = normalizeEmpresaSlug(new URLSearchParams(raw).get(EMPRESA_QUERY_PARAM));
    if (slug) return slug;
  }
  return null;
}

const readStored = (): string | null => {
  try { return normalizeEmpresaSlug(sessionStorage.getItem(STORE_KEY)); } catch { return null; }
};

/** Fixa a empresa da aba (usada quando a URL a informa); falha de storage é ignorada. */
export function rememberEmpresa(slug: string): void {
  const s = normalizeEmpresaSlug(slug);
  if (!s) return;
  try { sessionStorage.setItem(STORE_KEY, s); } catch { /* sem storage: a query/padrão continuam valendo */ }
}

/** Slug da empresa para as chamadas públicas (ver a ordem no topo do arquivo). */
export function resolveEmpresaSlug(explicit?: string | null): string {
  const given = normalizeEmpresaSlug(explicit);
  if (given) { rememberEmpresa(given); return given; }
  const fromUrl = typeof window === "undefined" ? null : empresaFromLocation();
  if (fromUrl) { rememberEmpresa(fromUrl); return fromUrl; }
  return readStored() ?? empresaPadrao();
}

/** Acrescenta `empresa` a uma query de link (convite, embed) só quando ela difere do padrão do build. */
export const withEmpresa = (params: URLSearchParams, empresa: string): URLSearchParams => {
  if (empresa !== empresaPadrao()) params.set(EMPRESA_QUERY_PARAM, empresa);
  return params;
};
