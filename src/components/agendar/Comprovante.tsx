import React, { useState } from "react";
import { Link } from "react-router";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, CalendarCheck, Check, Copy, Download, Mail, Printer } from "lucide-react";
import { PUBLIC_STATUS_LABEL, type PublicBookingResponse } from "@/shared/captacao";
import { copyToClipboard } from "@/lib/clipboard";
import { downloadText } from "@/lib/downloadFile";
import { formatSlotLong, manageLink } from "./agendarLogic";
import { usePublicPage } from "./PublicPageContext";
import { cardCls, primaryBtn, secondaryBtn } from "./styles";

function buildReceiptText(response: PublicBookingResponse): string {
  const a = response.appointment;
  const lines = [
    "COMPROVANTE DE AGENDAMENTO",
    `Agenda: ${a.agenda.name}`,
    `Horário: ${formatSlotLong(a.slotStart, a.agenda.timezone)}`,
    `Situação: ${PUBLIC_STATUS_LABEL[a.status]}`,
  ];
  if (response.manageToken) {
    lines.push("", `Código de consulta: ${response.manageToken}`, `Link: ${manageLink(response.manageToken)}`, "", "Guarde este código: ele permite consultar, cancelar ou excluir seus dados.");
  }
  return lines.join("\n");
}

interface ComprovanteProps {
  response: PublicBookingResponse;
}

/**
 * Conclusão do agendamento. O `manageToken` é exibido uma única vez (só existe em memória deste componente);
 * `CHECK_EMAIL` pede para verificar o e-mail e `BOOKED` mostra o comprovante.
 */
export const Comprovante: React.FC<ComprovanteProps> = ({ response }) => {
  const { page } = usePublicPage();
  const { appointment: a, manageToken, nextStep, emailStatus } = response;
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const pendingConfirmation = a.status === "PENDENTE_CONFIRMACAO";
  const link = manageToken ? manageLink(manageToken) : null;

  const copy = async (what: "code" | "link") => {
    const text = what === "code" ? manageToken : link;
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(what);
      window.setTimeout(() => setCopied(null), 2500);
    }
  };

  const download = () => {
    downloadText(buildReceiptText(response), "comprovante-agendamento.txt");
  };

  return (
    <div className="space-y-5">
      <section aria-labelledby="comprovante-title" className={`${cardCls} p-5 sm:p-6 space-y-4`}>
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            {nextStep === "CHECK_EMAIL" ? <Mail className="w-6 h-6 text-emerald-700" aria-hidden="true" /> : <CalendarCheck className="w-6 h-6 text-emerald-700" aria-hidden="true" />}
          </div>
          <div className="min-w-0" role="status">
            <h2 id="comprovante-title" className="text-xl font-black text-slate-800">
              {pendingConfirmation ? "Verifique seu e-mail" : "Agendamento realizado"}
            </h2>
            {pendingConfirmation ? (
              <p className="text-sm text-slate-700 mt-1">
                Enviamos um link para o e-mail informado. <strong>Seu horário só será garantido depois que você clicar nele</strong>
                {a.confirmExpiresAt ? <>; confirme até <strong>{formatSlotLong(a.confirmExpiresAt, a.agenda.timezone)}</strong></> : null}.
                Confira também a caixa de spam.
              </p>
            ) : nextStep === "CHECK_EMAIL" ? (
              <p className="text-sm text-slate-700 mt-1">
                {emailStatus === "SKIPPED"
                  ? "Não conseguimos enviar o e-mail de instruções agora. Guarde o código abaixo."
                  : "Enviamos as instruções para o seu e-mail. Confira também a caixa de spam."}
              </p>
            ) : (
              <p className="text-sm text-slate-700 mt-1">Seu horário está reservado. Guarde o código abaixo.</p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs font-black uppercase tracking-wider text-slate-600">Agenda</dt><dd className="font-bold text-slate-800">{a.agenda.name}</dd></div>
          <div><dt className="text-xs font-black uppercase tracking-wider text-slate-600">Horário</dt><dd className="font-bold text-slate-800 first-letter:uppercase">{formatSlotLong(a.slotStart, a.agenda.timezone)}</dd></div>
          <div><dt className="text-xs font-black uppercase tracking-wider text-slate-600">Situação</dt><dd className="font-bold text-slate-800">{PUBLIC_STATUS_LABEL[a.status]}</dd></div>
        </dl>
        {page.receiptMessage && <p role="note" className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-sm text-blue-900 whitespace-pre-line">{page.receiptMessage}</p>}
        {a.agenda.instructions && <p className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-sm text-sky-900 whitespace-pre-line">{a.agenda.instructions}</p>}
      </section>

      {manageToken && link && (
        <section aria-labelledby="codigo-title" className={`${cardCls} p-5 sm:p-6 space-y-4`}>
          <h2 id="codigo-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Seu código de consulta</h2>
          <div role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              <strong>Guarde este código agora: ele é mostrado só uma vez.</strong> É com ele que você consulta, cancela ou
              exclui seus dados. {nextStep === "BOOKED" ? "Como não há e-mail, se você perdê-lo somente o atendimento da unidade poderá cancelar o agendamento." : ""}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <div className="bg-white p-3 rounded-xl border border-slate-200 shrink-0">
              <QRCodeSVG value={link} size={144} role="img" aria-label="QR code com o link para consultar seu agendamento" />
            </div>
            <div className="min-w-0 w-full space-y-2">
              <p className="text-xs font-bold text-slate-600">Código</p>
              <p data-testid="manage-token" className="font-mono text-sm break-all bg-slate-50 border border-slate-200 rounded-lg p-2 select-all">{manageToken}</p>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button type="button" className={secondaryBtn} onClick={() => void copy("code")}>
                  {copied === "code" ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} Copiar código
                </button>
                <button type="button" className={secondaryBtn} onClick={() => void copy("link")}>
                  {copied === "link" ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} Copiar link
                </button>
              </div>
              <p className="sr-only" role="status" aria-live="polite">{copied ? "Copiado para a área de transferência" : ""}</p>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-col sm:flex-row gap-3 print:hidden">
        <button type="button" className={secondaryBtn} onClick={() => window.print()}>
          <Printer className="w-4 h-4" aria-hidden="true" /> Imprimir
        </button>
        <button type="button" className={secondaryBtn} onClick={download}>
          <Download className="w-4 h-4" aria-hidden="true" /> Baixar comprovante
        </button>
        {manageToken && (
          <Link to={`/agendar/agendamento/${manageToken}`} className={primaryBtn}>Ir para a consulta do agendamento</Link>
        )}
        <Link to="/agendar" className={secondaryBtn}>Voltar às agendas</Link>
      </div>
    </div>
  );
};
