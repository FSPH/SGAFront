/** Prefixo das chaves do rascunho local de campanha (localStorage). Módulo neutro: usado pelo logout e pelo rascunho. */
export const CAMPANHA_DRAFT_KEY_PREFIX = "acorde:campanha-draft:";

/** Remove TODOS os rascunhos de campanha do navegador (de qualquer usuário). Tolera storage indisponível. */
export function purgeCampanhaDrafts(): void {
  try {
    const ls = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && k.startsWith(CAMPANHA_DRAFT_KEY_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => ls.removeItem(k));
  } catch {
    /* storage indisponível: nada a limpar */
  }
}
