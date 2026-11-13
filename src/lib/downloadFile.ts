const REVOKE_DELAY_MS = 1000;

/** Dispara o download de um `Blob` no navegador (link temporário + liberação da URL do objeto). */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // adia a liberação: alguns navegadores ainda leem a URL depois do click
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/** Baixa `content` como arquivo de texto com o MIME informado (padrão `text/plain;charset=utf-8`). */
export function downloadText(content: string, filename: string, mime = "text/plain;charset=utf-8"): void {
  downloadBlob(new Blob([content], { type: mime }), filename);
}
