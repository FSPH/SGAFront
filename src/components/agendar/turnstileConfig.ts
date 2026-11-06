/** Chave pública do site (Turnstile). Vazia = widget não configurado neste ambiente (dev). */
export const turnstileSiteKey = (): string => (import.meta.env.VITE_TURNSTILE_SITEKEY as string | undefined)?.trim() ?? "";
