import React from "react";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { Card } from "./shared";
import { renderPreview, usaVariavelNome } from "./notificacoesLogic";

interface Props { channel: NotifChannel; subject: string; body: string }

const DESCRICAO = (saudar: boolean, alvo: string) =>
  saudar
    ? `Com dados fictícios. Quem tem nome cadastrado recebe ${alvo} começando com “Olá, <nome>!”. Use {{nome}} no texto para posicionar o nome você mesmo.`
    : "Com dados fictícios. O nome do destinatário entra onde está {{nome}} (sem nome cadastrado, aparece “equipe”).";

/** Pré-visualização com dados fictícios: e-mail em cartão, WhatsApp em balão. */
export const MessagePreview: React.FC<Props> = ({ channel, subject, body }) => {
  const saudar = !usaVariavelNome(body, channel === "whatsapp" ? "" : subject);
  if (channel === "whatsapp") {
    return (
      <Card title="Pré-visualização" description={DESCRICAO(saudar, "a mensagem")}>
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
    <Card title="Pré-visualização" description={DESCRICAO(saudar, "o e-mail")}>
      <div aria-live="polite" className="flex flex-col gap-2 rounded-xl bg-slate-50 p-4">
        <p data-testid="preview-subject" className="text-sm font-extrabold">{renderPreview(subject)}</p>
        {saudar && <p data-testid="preview-greeting" className="text-sm text-slate-800">Olá, Maria Souza!</p>}
        <p data-testid="preview-body" className="whitespace-pre-wrap text-sm text-slate-800">{renderPreview(body)}</p>
      </div>
    </Card>
  );
};
