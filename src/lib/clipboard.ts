/**
 * Copia `text` para a área de transferência. Tenta a Clipboard API moderna
 * e cai automaticamente para document.execCommand('copy') (HTTP, iframes, etc.).
 * Retorna `true` se copiou com sucesso.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // sem permissão ou contexto não-seguro; tenta o fallback
    }
  }
  // Fallback: textarea temporário + execCommand
  const el = document.createElement("textarea");
  el.value = text;
  el.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
  document.body.appendChild(el);
  el.focus();
  el.select();
  try {
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    document.body.removeChild(el);
    return false;
  }
}
