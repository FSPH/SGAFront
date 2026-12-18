/** Telefone BR (celular com DDD) para o módulo de WhatsApp. O back devolve só dígitos com DDI 55. */

export const onlyDigits = (s: string): string => s.replace(/\D/g, "");

/** `5582999998888` -> `(82) 99999-8888` (sem o 55). Valores fora do padrão voltam como vieram. */
export function formatPhone(raw: string): string {
  let d = onlyDigits(raw);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw;
}

export interface PhoneEntry { telefone: string; nome?: string }

const isPhone = (s: string): boolean => onlyDigits(s).length >= 10;

/**
 * Destinatários digitados, um por linha (ou separados por vírgula/ponto e vírgula). Pedaço com 10+ dígitos é telefone; o resto é o
 * nome (do telefone anterior da mesma linha; se vier antes, do próximo). Também aceita "Nome <telefone>".
 * Ex.: "82 99999-8888, Ana Souza" · "Bruno Lima <82988887777>" · "(82) 99999-8888".
 */
export function parsePhoneEntries(raw: string): PhoneEntry[] {
  const out: PhoneEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const first = out.length; // só anexa nome a telefones desta mesma linha
    let pendingName: string | undefined;
    for (const part of line.split(/[;,\t]/).map((p) => p.trim()).filter(Boolean)) {
      const angle = /^(.*?)<\s*([^<>]+?)\s*>$/.exec(part);
      if (angle && isPhone(angle[2])) {
        const nome = angle[1].trim();
        out.push({ telefone: onlyDigits(angle[2]), ...(nome ? { nome } : {}) });
        pendingName = undefined;
      } else if (isPhone(part)) {
        out.push({ telefone: onlyDigits(part), ...(pendingName ? { nome: pendingName } : {}) });
        pendingName = undefined;
      } else if (out.length > first && !out[out.length - 1].nome) {
        out[out.length - 1].nome = part;
      } else {
        pendingName = part;
      }
    }
  }
  return out;
}
