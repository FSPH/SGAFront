import { hostAllowed } from "@/components/captacao/pagina/embedCode";

export type Corners = "retos" | "suaves" | "arredondados";

/** Parâmetros do agendamento incorporado (os mesmos do código gerado na Página de agendamento). */
export interface EmbedParams {
  color: string;
  corners: Corners;
  siteFont: boolean;
  header: boolean;
  consult: boolean;
  /** `todos` | `servico:<id>` | `agenda:<slug>` */
  start: string;
  /** Fonte do site que incorpora (só nomes comuns de fonte; nunca CSS arbitrário). */
  fontFamily: string | null;
}

export const DEFAULT_PARAMS: EmbedParams = { color: "#2563EB", corners: "suaves", siteFont: true, header: true, consult: true, start: "todos", fontFamily: null };
const STORE_KEY = "sga_embed_params";

const START_RE = /^(todos|servico:\d{1,9}|agenda:[a-z0-9-]{2,80})$/;

/** Lê e valida os parâmetros da URL (valor inválido cai no padrão: nunca vira CSS nem rota sem checagem). */
export function parseEmbedParams(search: string | URLSearchParams): EmbedParams {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  const cor = q.get("cor") ?? "";
  const cantos = q.get("cantos");
  const inicio = q.get("inicio") ?? "";
  return {
    color: /^[0-9a-fA-F]{6}$/.test(cor) ? `#${cor.toUpperCase()}` : DEFAULT_PARAMS.color,
    corners: cantos === "retos" || cantos === "arredondados" || cantos === "suaves" ? cantos : DEFAULT_PARAMS.corners,
    siteFont: q.get("fonte") !== "padrao",
    header: q.get("cabecalho") !== "nao",
    consult: q.get("consulta") !== "nao",
    start: START_RE.test(inicio) ? inicio : "todos",
    fontFamily: /^[\w\s,'"-]{1,120}$/.test(q.get("ff") ?? "") ? (q.get("ff") as string) : null,
  };
}

/** Rota inicial para o "começar em" (null = a lista de serviços). */
export function startPath(start: string): string | null {
  if (start.startsWith("servico:")) return `/agendar?servico=${start.slice(8)}`;
  if (start.startsWith("agenda:")) return `/agendar/${start.slice(7)}`;
  return null;
}

export const storeParams = (p: EmbedParams) => { try { sessionStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch { /* sessão indisponível: segue o padrão */ } };
export function storedParams(): EmbedParams {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT_PARAMS;
    const p = JSON.parse(raw) as Partial<EmbedParams>;
    return parseEmbedParams(new URLSearchParams({ cor: (p.color ?? "").replace("#", ""), cantos: p.corners ?? "", fonte: p.siteFont === false ? "padrao" : "site", cabecalho: p.header === false ? "nao" : "sim", consulta: p.consult === false ? "nao" : "sim", inicio: p.start ?? "todos", ff: p.fontFamily ?? "" }));
  } catch { return DEFAULT_PARAMS; }
}

type Win = Pick<Window, "location" | "document"> & { parent: unknown; top: unknown };

/** A página está dentro de um iframe? */
export const isFramed = (w: Win = window as unknown as Win): boolean => { try { return w.top !== (w as unknown as Window); } catch { return true; } };

/** Host da página que incorpora (ancestorOrigins no Chrome/Safari; senão o referrer). `null` = não foi possível saber. */
export function ancestorHost(w: { location: { ancestorOrigins?: ArrayLike<string> }; document: { referrer: string } } = window): string | null {
  const first = w.location.ancestorOrigins?.[0];
  const raw = first && first !== "null" ? first : w.document.referrer;
  if (!raw) return null;
  try { return new URL(raw).hostname.toLowerCase(); } catch { return null; }
}

/** Dentro de um iframe, só abre em site autorizado; sem saber quem incorpora, recusa (fail-closed). */
export function embedAllowed(host: string | null, domains: readonly string[]): boolean {
  return host !== null && hostAllowed(host, domains);
}

/** Origem a usar no postMessage para a página que incorpora (nunca "*" quando se sabe quem é). */
export function parentOrigin(w: { location: { ancestorOrigins?: ArrayLike<string> }; document: { referrer: string } } = window): string {
  const first = w.location.ancestorOrigins?.[0];
  const raw = first && first !== "null" ? first : w.document.referrer;
  try { return raw ? new URL(raw).origin : "*"; } catch { return "*"; }
}

const MSG_PREFIX = "sga:";

/** Avisos para a página que incorpora (altura e agendamento concluído). Só números, texto de cadastro e a data: nenhum dado pessoal. */
export function postToHost(message: { type: "sga:altura"; height: number } | { type: "sga:agendamento-concluido"; servico: string; agenda: string; data: string }): void {
  if (!isFramed()) return;
  try { (window.parent as Window).postMessage(message, parentOrigin()); } catch { /* sem pai acessível */ }
}
export const isSgaMessage = (t: unknown): boolean => typeof t === "string" && t.startsWith(MSG_PREFIX);
