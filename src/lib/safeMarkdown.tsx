import type { ReactNode } from "react";

/**
 * Markdown seguro para textos de consentimento e de e-mail: SEM HTML cru (tudo vira nó React, escapado pelo React).
 * Suporta **negrito**, *itálico*, listas ("- item") e, opcionalmente, links [texto](https://...) só http(s).
 * Quebra de linha simples é preservada (<br>); linha em branco separa parágrafos. Texto antigo (sem marcações) se mantém igual.
 */

const LINK_RE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/;
const BOLD_RE = /\*\*(?=\S)(.+?)(?<=\S)\*\*/;
const ITALIC_RE = /(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/;

/** URL permitida nos links: só http(s) (descarta javascript:, data: etc.). */
function safeHref(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

type Match = { index: number; length: number; node: (key: string) => ReactNode };

function firstMatch(text: string, allowLinks: boolean): Match | null {
  const candidates: Match[] = [];
  const bold = BOLD_RE.exec(text);
  if (bold) candidates.push({ index: bold.index, length: bold[0].length, node: (key) => <strong key={key}>{renderInline(bold[1], allowLinks, key)}</strong> });
  const italic = ITALIC_RE.exec(text);
  if (italic) candidates.push({ index: italic.index, length: italic[0].length, node: (key) => <em key={key}>{renderInline(italic[1], allowLinks, key)}</em> });
  if (allowLinks) {
    const link = LINK_RE.exec(text);
    const href = link ? safeHref(link[2]) : null;
    if (link && href) {
      candidates.push({
        index: link.index,
        length: link[0].length,
        node: (key) => (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {link[1]}
          </a>
        ),
      });
    }
  }
  return candidates.sort((a, b) => a.index - b.index || b.length - a.length)[0] ?? null;
}

function renderInline(text: string, allowLinks: boolean, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const m = firstMatch(rest, allowLinks);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    out.push(m.node(`${keyPrefix}-${n++}`));
    rest = rest.slice(m.index + m.length);
  }
  return out;
}

const isItem = (line: string) => /^- +\S/.test(line);

type Block = { kind: "p"; lines: string[] } | { kind: "ul"; items: string[] };

/** Linhas em branco separam parágrafos; "- item" consecutivos viram uma lista; as demais linhas ficam no parágrafo. */
function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    let current: Block | null = null;
    for (const line of chunk.split("\n")) {
      if (isItem(line)) {
        const item = line.replace(/^- +/, "");
        if (current?.kind === "ul") current.items.push(item);
        else blocks.push((current = { kind: "ul", items: [item] }));
      } else if (current?.kind === "p") {
        current.lines.push(line);
      } else {
        blocks.push((current = { kind: "p", lines: [line] }));
      }
    }
  }
  return blocks.filter((blk) => (blk.kind === "ul" ? blk.items.length > 0 : blk.lines.some((l) => l.trim() !== "")));
}

/** Texto com formatação segura (negrito, itálico, listas e, se `allowLinks`, links http/https). */
export function FormattedText({ text, allowLinks = false, className }: { text: string; allowLinks?: boolean; className?: string }) {
  return (
    <div className={className}>
      {parseBlocks(text).map((block, i) =>
        block.kind === "ul" ? (
          <ul key={i} className="my-1 list-disc space-y-0.5 pl-5">
            {block.items.map((item, j) => <li key={j}>{renderInline(item, allowLinks, `l${i}-${j}`)}</li>)}
          </ul>
        ) : (
          <p key={i} className="my-1 first:mt-0 last:mb-0">
            {block.lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {renderInline(line, allowLinks, `p${i}-${j}`)}
              </span>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
