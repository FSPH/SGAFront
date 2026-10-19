const LOWERCASE_PARTICLES = new Set(["da", "de", "do", "das", "dos", "e"]);

/** Normaliza o nome para a síntese de voz: caixa alta é soletrada por muitas vozes pt-BR. */
export function formatNameForSpeech(name: string): string {
  return name
    .replace(/[^\p{L}\s'-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => {
      const lower = word.toLocaleLowerCase("pt-BR");
      if (i > 0 && LOWERCASE_PARTICLES.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
    })
    .join(" ");
}
