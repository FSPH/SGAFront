declare global {
  interface Window {
    electronAPI?: {
      printTicket: (html: string) => Promise<{ success: boolean; error?: string }>;
    };
  }
}

export interface PrintResult {
  success: boolean;
  error?: string;
}

/** URL pública de acompanhamento da senha (alvo do QR Code impresso). */
export const ticketTrackingUrl = (ticketId: number): string => `https://sga.fsph.se.gov.br/#/ticket/${ticketId}`;

const escapeHtml = (v: string): string =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ─────────────────────────────────────────────────────────────────
//  Helper: monta o HTML completo da bobina para o Electron imprimir
// ─────────────────────────────────────────────────────────────────
export function buildThermalHTML(params: {
  ticketNumber: string;
  serviceName: string;
  isPriority: boolean;
  priorityName?: string;
  ticketUrl: string;
  qrSvgHTML: string;
  customerName?: string;
}): string {
  const { qrSvgHTML } = params;
  // Textos vindos de dados (nome do doador/serviço) são escapados: o HTML é injetado numa janela de impressão.
  const ticketNumber = escapeHtml(params.ticketNumber);
  const serviceName = escapeHtml(params.serviceName);
  const priorityName = params.priorityName !== undefined ? escapeHtml(params.priorityName) : undefined;
  const customerName = params.customerName ? escapeHtml(params.customerName) : undefined;
  const isPriority = params.isPriority;
  const now = new Date();
  const date = now.toLocaleDateString('pt-BR');
  const time = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: 70mm auto; margin: 0; }
    *, *::before, *::after {
      box-sizing: border-box; margin: 0; padding: 0;
      color: #000 !important; background: transparent !important;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    html, body { width: 70mm; background: #fff !important; font-family: Arial, Helvetica, sans-serif; }
    .box {
      width: 66mm; margin: 0 auto; padding: 5mm 0 6mm;
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .service { font-size: 13pt; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 2mm; }
    .priority-badge {
      display: inline-block; border: 1.5pt solid #000; border-radius: 2mm;
      padding: 0.5mm 2mm; font-size: 7pt; font-weight: bold;
      text-transform: uppercase; margin-bottom: 2mm;
    }
    .number { font-size: 42pt; font-weight: 900; line-height: 1; margin-bottom: 3mm; }
    .customer-name { font-size: 11pt; font-weight: bold; text-transform: uppercase; margin-bottom: 3mm; word-break: break-word; max-width: 100%; }
    .qr-container { margin-bottom: 2mm; }
    .qr-container svg { width: 35mm !important; height: 35mm !important; }
    .track-text { font-size: 9pt; font-weight: 900; text-transform: uppercase; margin-bottom: 4mm; }
    .divider { width: 100%; border-top: 1.5pt dashed #000; margin-bottom: 3mm; }
    .footer-msg { font-size: 10pt; font-weight: bold; margin-bottom: 2mm; }
    .footer-date { font-size: 8pt; }
  </style>
</head>
<body>
  <div class="box">
    <div class="service">${serviceName}</div>
    ${isPriority ? `<div class="priority-badge">${priorityName ?? 'Prioritário'}</div>` : ''}
    <div class="number">${ticketNumber}</div>
    ${customerName ? `<div class="customer-name">${customerName}</div>` : ''}

    <div class="qr-container">${qrSvgHTML}</div>
    <div class="track-text">ACOMPANHE PELO CELULAR</div>

    <div class="divider"></div>

    <div class="footer-msg">Aguarde a sua chamada no painel!</div>
    <div class="footer-date">${date} - ${time}</div>
  </div>
</body>
</html>`;
}

/** Imprime o HTML da bobina: Electron (silencioso) se existir; senão a impressão do navegador via iframe oculto. */
export async function printThermalHTML(html: string): Promise<PrintResult> {
  if (window.electronAPI) return window.electronAPI.printTicket(html);
  return new Promise<PrintResult>((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:0;height:0;border:0;';
    const cleanup = () => setTimeout(() => frame.remove(), 1000);
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve({ success: true });
      } catch {
        resolve({ success: false, error: 'Não foi possível abrir a impressão do navegador.' });
      } finally {
        cleanup();
      }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
