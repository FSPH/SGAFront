import { empresaPadrao, resolveEmpresaSlug } from "@/lib/empresa";
import { normalizeDomain } from "@/shared/captacaoPagina";

export type EmbedFormat = "quadro" | "flutuante" | "botao";
export type EmbedCorners = "retos" | "suaves" | "arredondados";
export type EmbedStart = "todos" | "servico" | "agenda";
export type EmbedKind = "script" | "iframe";

export interface EmbedOptions {
  format: EmbedFormat;
  color: string;
  corners: EmbedCorners;
  siteFont: boolean;
  header: boolean;
  consult: boolean;
  start: EmbedStart;
  serviceId: number | null;
  agendaSlug: string;
  width: "auto" | "fixa";
  px: string;
  buttonText: string;
  position: "direita" | "esquerda";
  events: boolean;
  kind: EmbedKind;
}

export const DEFAULT_EMBED: EmbedOptions = {
  format: "quadro", color: "#2563EB", corners: "suaves", siteFont: true, header: true, consult: true, start: "todos", serviceId: null, agendaSlug: "",
  width: "auto", px: "420", buttonText: "Agendar atendimento", position: "direita", events: true, kind: "script",
};

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const isHex = (v: string): boolean => HEX_RE.test(v);

/** Código de "começar em": todos | servico:<id> | agenda:<slug> (sem nada digitado cai em "todos"). */
export function startCode(o: Pick<EmbedOptions, "start" | "serviceId" | "agendaSlug">): string {
  if (o.start === "servico" && o.serviceId) return `servico:${o.serviceId}`;
  if (o.start === "agenda" && /^[a-z0-9-]{2,80}$/.test(o.agendaSlug)) return `agenda:${o.agendaSlug}`;
  return "todos";
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sanitizePx = (px: string) => String(Math.min(2000, Math.max(320, Number(px.replace(/\D/g, "")) || 420)));

/** Parâmetros do agendamento incorporado (query do /agendar/embed e data-* do script), sem texto livre além do botão. */
export function embedParams(o: EmbedOptions): Record<string, string> {
  // A empresa só entra no código quando difere do padrão do build (o embed roda contra o mesmo SGA, que já assume o padrão).
  const empresa = resolveEmpresaSlug();
  return {
    ...(empresa !== empresaPadrao() ? { empresa } : {}),
    cor: (isHex(o.color) ? o.color : DEFAULT_EMBED.color).replace("#", "").toUpperCase(),
    cantos: o.corners, fonte: o.siteFont ? "site" : "padrao", cabecalho: o.header ? "sim" : "nao", consulta: o.consult ? "sim" : "nao", inicio: startCode(o),
  };
}

/** Código para colar no site. `base` = origem do SGA (https://sga.exemplo.gov.br); o link do iframe usa a rota de hash do app. */
export function buildEmbedCode(o: EmbedOptions, base: string): string {
  const origin = base.replace(/\/$/, "");
  const p = embedParams(o);
  if (o.kind === "iframe") {
    const q = new URLSearchParams(p).toString();
    const w = o.width === "auto" ? "100%" : `${sanitizePx(o.px)}px`;
    return `<iframe src="${origin}/#/agendar/embed?${q}"\n  title="Agendamento online" loading="lazy"\n  style="width: ${w}; max-width: 100%; height: 760px; border: 0">\n</iframe>`;
  }
  const attrs = [
    ...(o.format === "quadro" ? ['data-alvo="#sga-agendamento"'] : []),
    `data-formato="${o.format}"`, `data-cor="#${p.cor}"`, `data-cantos="${o.corners}"`, `data-fonte="${p.fonte}"`, `data-cabecalho="${p.cabecalho}"`, `data-consulta="${p.consulta}"`, `data-inicio="${p.inicio}"`,
    ...(p.empresa ? [`data-empresa="${p.empresa}"`] : []),
    ...(o.format === "quadro" ? [`data-largura="${o.width === "auto" ? "auto" : sanitizePx(o.px)}"`] : []),
    ...(o.format === "flutuante" ? [`data-texto-botao="${esc(o.buttonText)}"`, `data-posicao="${o.position}"`] : []),
    `data-evento="${o.events ? "sim" : "nao"}"`,
  ];
  const lead = o.format === "quadro" ? '<div id="sga-agendamento"></div>\n' : o.format === "botao" ? `<button type="button" data-sga-agendar>${esc(o.buttonText)}</button>\n` : "";
  let code = `${lead}<script src="${origin}/embed.js" async\n  ${attrs.join("\n  ")}>\n</script>`;
  if (o.events) {
    code += `\n\n<script>\n  // Opcional: acompanhar agendamentos concluídos (sem dados pessoais)\n  window.addEventListener("sga:agendamento-concluido", function (e) {\n    console.log(e.detail.servico, e.detail.agenda, e.detail.data);\n  });\n</script>`;
  }
  return code;
}

/** Aviso sob o código conforme o tipo e o formato. */
export function embedNote(o: Pick<EmbedOptions, "kind" | "format">): { text: string; warn: boolean } {
  if (o.kind === "iframe") {
    return o.format === "quadro"
      ? { text: "Use o iframe só quando o sistema não aceitar scripts. A altura fica fixa e o aviso de conclusão não é enviado.", warn: false }
      : { text: "O iframe só funciona no formato Quadro na página. Para botão, use o script.", warn: true };
  }
  return { text: "Cole no HTML da página, no ponto onde o agendamento deve aparecer. O script carrega sozinho, se ajusta à altura e à tela do celular.", warn: false };
}

/** Corpo do e-mail "enviar ao responsável pelo site" (mailto), com o código e instruções curtas. */
export function embedMailto(code: string, domains: readonly string[]): string {
  const body = `Olá,\n\nSegue o código para colocar o agendamento online no site.\n\n1. Cole o código no HTML da página, no ponto onde o agendamento deve aparecer.\n2. Confirme que o site${domains.length ? ` (${domains.join(", ")})` : ""} está na lista de sites autorizados.\n3. Abra a página e faça um agendamento de teste.\n\n${code}\n`;
  return `mailto:?subject=${encodeURIComponent("Código do agendamento online")}&body=${encodeURIComponent(body)}`;
}

/** Valida e normaliza um site digitado na lista de autorizados. */
export function addDomain(list: readonly string[], raw: string): { ok: true; list: string[] } | { ok: false; error: string } {
  const d = normalizeDomain(raw);
  if (!d) return { ok: false, error: "Endereço inválido. Informe só o domínio, como www.exemplo.se.gov.br." };
  if (list.includes(d)) return { ok: false, error: "Este site já está na lista." };
  return { ok: true, list: [...list, d] };
}

/** O host (de `ancestorOrigins`/referrer) está autorizado? `*.x.y` cobre subdomínios (não o próprio x.y). */
export function hostAllowed(host: string, allowed: readonly string[]): boolean {
  const h = host.toLowerCase();
  return allowed.some((rule) => (rule.startsWith("*.") ? h.endsWith(rule.slice(1)) && h.length > rule.length - 1 : h === rule));
}
