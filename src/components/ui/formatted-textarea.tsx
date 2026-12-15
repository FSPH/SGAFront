import { useRef, useState } from "react";
import { Bold, Eye, Italic, Link2, List, Pencil } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { FormattedText } from "@/lib/safeMarkdown";
import { applyFormat, type FormatKind } from "@/lib/markdownFormat";
import { cn } from "@/lib/utils";

interface Props extends Omit<React.ComponentProps<typeof Textarea>, "value" | "onChange"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Mostra o botão de link (consentimento sim; e-mail não: link só pela variável {link}). */
  allowLinks?: boolean;
}

const TOOLS: { kind: FormatKind; label: string; Icon: typeof Bold }[] = [
  { kind: "bold", label: "Negrito", Icon: Bold },
  { kind: "italic", label: "Itálico", Icon: Italic },
  { kind: "list", label: "Lista", Icon: List },
  { kind: "link", label: "Link", Icon: Link2 },
];

const toolBtn =
  "inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/**
 * Campo de texto com barra de formatação (negrito, itálico, lista e, opcionalmente, link) e prévia.
 * O texto continua sendo texto simples com Markdown seguro: nada de HTML é gravado nem renderizado.
 */
export function FormattedTextarea({ value, onValueChange, allowLinks = false, id, maxLength, className, disabled, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  const format = (kind: FormatKind) => {
    const el = ref.current;
    if (!el) return;
    const result = applyFormat(kind, value, el.selectionStart, el.selectionEnd, maxLength);
    if (!result) return;
    onValueChange(result.value);
    // Restaura foco e seleção depois que o React aplica o novo valor.
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.selStart, result.selEnd);
    });
  };

  return (
    <div className="space-y-2">
      <div role="toolbar" aria-label="Formatação do texto" className="flex flex-wrap items-center gap-1.5">
        {TOOLS.filter((t) => allowLinks || t.kind !== "link").map(({ kind, label, Icon }) => (
          <button key={kind} type="button" className={toolBtn} aria-label={label} title={label} disabled={disabled || preview} onClick={() => format(kind)}>
            <Icon className="size-4" aria-hidden="true" />
          </button>
        ))}
        <button type="button" className={cn(toolBtn, "ml-auto")} aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
          {preview ? <Pencil className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          {preview ? "Editar" : "Prévia"}
        </button>
      </div>
      {preview ? (
        <div
          role="region"
          aria-label="Prévia do texto formatado"
          className="min-h-20 rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-800"
        >
          {value.trim() ? <FormattedText text={value} allowLinks={allowLinks} /> : <p className="text-slate-500">Nada para mostrar.</p>}
        </div>
      ) : (
        <Textarea ref={ref} id={id} value={value} maxLength={maxLength} disabled={disabled} className={className} onChange={(e) => onValueChange(e.target.value)} {...rest} />
      )}
    </div>
  );
}
