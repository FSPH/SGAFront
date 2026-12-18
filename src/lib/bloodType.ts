/** Cores por grupo ABO (fundo suave + texto escuro, contraste AA). Evita vermelho/amarelo/verde, que já significam situação do estoque. */
export type GrupoAbo = "A" | "B" | "AB" | "O";

export const GRUPO_ABO_COLORS: Record<GrupoAbo | "?", { bg: string; fg: string }> = {
  A: { bg: "#DBEAFE", fg: "#1E40AF" },
  B: { bg: "#EDE9FE", fg: "#5B21B6" },
  AB: { bg: "#CCFBF1", fg: "#115E59" },
  O: { bg: "#FFEDD5", fg: "#9A3412" },
  "?": { bg: "#F1F5F9", fg: "#475569" },
};

/** "O-", "AB+", "a positivo" -> grupo ABO; desconhecido -> "?". */
export function grupoAbo(tipo: string | null | undefined): GrupoAbo | "?" {
  const m = /^\s*(AB|A|B|O)(?![A-Za-z])/i.exec(tipo ?? "");
  return m ? (m[1].toUpperCase() as GrupoAbo) : "?";
}

export const corDoTipo = (tipo: string | null | undefined) => GRUPO_ABO_COLORS[grupoAbo(tipo)];
