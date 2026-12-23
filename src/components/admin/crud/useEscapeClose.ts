import { useEffect, useRef } from "react";

/**
 * Esc fecha um painel lateral. Respeita o que estiver por cima: diálogo/menu aberto, ou evento já tratado (ex.: Select),
 * fecham primeiro. Com `dirty`, pergunta antes de descartar o que foi digitado.
 */
export function useEscapeClose(onClose: () => void, dirty?: () => boolean): void {
  const closeRef = useRef(onClose);
  const dirtyRef = useRef(dirty);
  closeRef.current = onClose;
  dirtyRef.current = dirty;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"],[role="listbox"],[role="menu"]')) return;
      if (dirtyRef.current?.() && !window.confirm("Descartar as alterações não salvas?")) return;
      closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
