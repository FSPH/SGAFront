import React from "react";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { Card } from "./shared";
import { renderPreview, usaVariavelNome } from "./notificacoesLogic";

interface Props { channel: NotifChannel; subject: string; body: string }

const DESCRICAO = (saudar: boolean) =>
  saudar
    ? `Com dados fictícios. Quem tem nome cadastrado recebe a mensagem começando com “Olá, <nome>!”. Use {{nome}} no texto para posicionar o nome você mesmo.`
    : "Com dados fictícios. O nome do destinatário entra onde está {{nome}} (sem nome cadastrado, aparece “equipe”).";

/** Pré-visualização com dados fictícios: no WhatsApp, a mensagem em balão; no e-mail, só o assunto (o corpo é fixo). */
export const MessagePreview: React.FC<Props> = ({ channel, subject, body }) => {
  if (channel === "whatsapp") {
    const saudar = !usaVariavelNome(body);
    return (
      <Card title="Pré-visualização" description={DESCRICAO(saudar)}>
        <div aria-live="polite" className="rounded-xl bg-emerald-50 p-4">
          <div className="ml-auto flex w-fit max-w-md flex-col gap-1 rounded-2xl rounded-tr-sm bg-emerald-200 px-4 py-3 text-sm text-slate-900 shadow-sm">
            {saudar && <p data-testid="preview-greeting">Olá, Maria Souza!</p>}
            <p data-testid="preview-body" className="whitespace-pre-wrap break-words">{renderPreview(body)}</p>
          </div>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Pré-visualização do assunto" description="Com dados fictícios. No envio, entram os tipos críticos reais.">
      <div aria-live="polite" className="rounded-xl bg-slate-50 p-4">
        <p data-testid="preview-subject" className="text-sm font-extrabold">{renderPreview(subject)}</p>
      </div>
    </Card>
  );
};
