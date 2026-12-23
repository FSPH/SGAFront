import React, { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/apiClient";
import { onlyDigits } from "@/lib/phone";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { Card, FormField, btnCls, errCls, helpCls } from "./shared";
import { channelApi } from "./channels";
import { notifErrorMessage } from "./notificacoesLogic";
import type { EvolutionConfigured } from "./WhatsAppStatus";

interface Props { channel: NotifChannel; dirty: boolean; evolutionConfigured?: EvolutionConfigured }

const PHONE_INVALID = "Telefone inválido: informe o celular com DDD, por exemplo 82 99999-8888.";

/** Envia a mensagem já salva para um único contato (e-mail ou telefone), para conferir o canal. */
export const TestCard: React.FC<Props> = ({ channel, dirty, evolutionConfigured }) => {
  const whatsapp = channel === "whatsapp";
  const [contato, setContato] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    const value = whatsapp ? onlyDigits(contato) : contato.trim();
    if (!value) { setResult({ ok: false, text: whatsapp ? "Informe o telefone de destino." : "Informe o e-mail de destino." }); return; }
    if (whatsapp && value.length < 10) { setResult({ ok: false, text: PHONE_INVALID }); return; }
    setSending(true);
    setResult(null);
    try {
      await channelApi(channel).sendTest(value);
      setResult({ ok: true, text: whatsapp ? "Mensagem de teste enviada." : "E-mail de teste enviado." });
    } catch (e) {
      const invalidPhone = whatsapp && e instanceof ApiError && e.status === 400;
      setResult({ ok: false, text: invalidPhone ? PHONE_INVALID : notifErrorMessage(e, "Não foi possível enviar o teste.", channel) });
    } finally {
      setSending(false);
    }
  };

  return (
    <Card
      title={whatsapp ? "Enviar mensagem de teste" : "Enviar e-mail de teste"}
      description={whatsapp ? "Usa a Evolution API do servidor. O teste usa a mensagem já salva." : "Usa o SMTP do sistema e o estoque real deste momento, com o assunto já salvo."}
    >
      <div className="flex flex-wrap items-end gap-3">
        <FormField id="notif-test-contato" label={whatsapp ? "Telefone de destino" : "E-mail de destino"} className="min-w-64 flex-1">
          {(aria) => whatsapp
            ? <Input {...aria} type="tel" inputMode="tel" value={contato} onChange={(e) => setContato(e.target.value)} placeholder="82 99999-8888" />
            : <Input {...aria} type="email" value={contato} onChange={(e) => setContato(e.target.value)} placeholder="nome@exemplo.com" />}
        </FormField>
        <Button className={btnCls} variant="outline" onClick={() => void send()} disabled={sending || (whatsapp && evolutionConfigured === false)}>
          <Send /> {sending ? "Enviando..." : whatsapp ? "Enviar mensagem de teste" : "Enviar e-mail de teste"}
        </Button>
      </div>
      {whatsapp && evolutionConfigured === false && <p className={helpCls}>O teste fica indisponível enquanto a Evolution não estiver configurada no servidor.</p>}
      {dirty && <p className={helpCls}>Há alterações não salvas: salve antes para testar {whatsapp ? "a nova mensagem" : "o novo assunto"}.</p>}
      {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-[13px] font-bold text-green-700" : errCls}>{result.text}</p>}
    </Card>
  );
};
