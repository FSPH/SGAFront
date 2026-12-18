import React from "react";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { Card } from "./shared";
import { renderPreview } from "./notificacoesLogic";

interface Props { channel: NotifChannel; subject: string; body: string }

/** Pré-visualização com dados fictícios: e-mail em cartão, WhatsApp em balão. */
export const MessagePreview: React.FC<Props> = ({ channel, subject, body }) => {
  if (channel === "whatsapp") {
    return (
      <Card title="Pré-visualização" description="Com dados fictícios. Quem tem nome cadastrado recebe a mensagem começando com “Olá, <nome>!”.">
        <div aria-live="polite" className="rounded-xl bg-emerald-50 p-4">
          <div className="ml-auto flex w-fit max-w-md flex-col gap-1 rounded-2xl rounded-tr-sm bg-emerald-200 px-4 py-3 text-sm text-slate-900 shadow-sm">
            <p data-testid="preview-greeting">Olá, Maria Souza!</p>
            <p data-testid="preview-body" className="whitespace-pre-wrap break-words">{renderPreview(body)}</p>
          </div>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Pré-visualização" description="Com dados fictícios. Quem tem nome cadastrado recebe o e-mail começando com “Olá, <nome>!”.">
      <div aria-live="polite" className="flex flex-col gap-2 rounded-xl bg-slate-50 p-4">
        <p data-testid="preview-subject" className="text-sm font-extrabold">{renderPreview(subject)}</p>
        <p data-testid="preview-greeting" className="text-sm text-slate-800">Olá, Maria Souza!</p>
        <p data-testid="preview-body" className="whitespace-pre-wrap text-sm text-slate-800">{renderPreview(body)}</p>
      </div>
    </Card>
  );
};
