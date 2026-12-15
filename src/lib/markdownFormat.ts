/** Barra de formatação dos campos de texto (Markdown seguro): funções puras sobre o texto e a seleção. */
export type FormatKind = "bold" | "italic" | "list" | "link";
export type FormatResult = { value: string; selStart: number; selEnd: number };

const MARKER: Record<"bold" | "italic", string> = { bold: "**", italic: "*" };
const PLACEHOLDER = "texto";

function wrap(value: string, start: number, end: number, marker: string): FormatResult {
  const selected = value.slice(start, end);
  // Seleção já marcada (por dentro ou por fora) => desfaz.
  if (selected.length > marker.length * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(marker.length, selected.length - marker.length);
    return { value: value.slice(0, start) + inner + value.slice(end), selStart: start, selEnd: start + inner.length };
  }
  if (value.slice(start - marker.length, start) === marker && value.slice(end, end + marker.length) === marker && start > 0) {
    return { value: value.slice(0, start - marker.length) + selected + value.slice(end + marker.length), selStart: start - marker.length, selEnd: end - marker.length };
  }
  const inner = selected || PLACEHOLDER;
  const next = value.slice(0, start) + marker + inner + marker + value.slice(end);
  return { value: next, selStart: start + marker.length, selEnd: start + marker.length + inner.length };
}

function toggleList(value: string, start: number, end: number): FormatResult {
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", end);
  const lineEnd = nl === -1 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const allItems = lines.every((l) => /^- /.test(l));
  const next = lines.map((l) => (allItems ? l.replace(/^- /, "") : /^- /.test(l) ? l : `- ${l}`)).join("\n");
  return { value: value.slice(0, lineStart) + next + value.slice(lineEnd), selStart: lineStart, selEnd: lineStart + next.length };
}

function insertLink(value: string, start: number, end: number): FormatResult {
  const text = value.slice(start, end) || PLACEHOLDER;
  const url = "https://";
  const next = `${value.slice(0, start)}[${text}](${url})${value.slice(end)}`;
  const urlStart = start + text.length + 3;
  return { value: next, selStart: urlStart, selEnd: urlStart + url.length };
}

/** Aplica a formatação à seleção. `maxLength` (se informado) impede estourar o limite do campo (devolve null). */
export function applyFormat(kind: FormatKind, value: string, start: number, end: number, maxLength?: number): FormatResult | null {
  const result =
    kind === "list" ? toggleList(value, start, end) : kind === "link" ? insertLink(value, start, end) : wrap(value, start, end, MARKER[kind]);
  return maxLength !== undefined && result.value.length > maxLength && result.value.length > value.length ? null : result;
}
