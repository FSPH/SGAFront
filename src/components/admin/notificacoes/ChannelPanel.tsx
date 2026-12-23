import React, { useCallback } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { notificacoesWhatsappService } from "@/services/notificacoesWhatsappService";
import type { NotifChannel } from "@/shared/notificacoesInternas";
import { DestinatariosTab } from "./DestinatariosTab";
import { GeralTab } from "./GeralTab";
import { HistoricoTab } from "./HistoricoTab";
import { MensagemTab } from "./MensagemTab";
import { useConfigForm } from "./useConfigForm";
import { useRemote } from "./useRemote";
import type { EvolutionConfigured } from "./WhatsAppStatus";

/** Status da Evolution (só consulta no WhatsApp). `null` enquanto carrega ou se a consulta falhar: não bloqueia nada. */
function useEvolutionStatus(channel: NotifChannel): EvolutionConfigured | undefined {
  const load = useCallback(
    () => (channel === "whatsapp" ? notificacoesWhatsappService.getStatus().then((s) => s.configured) : Promise.resolve(true)),
    [channel],
  );
  const status = useRemote(load);
  if (channel !== "whatsapp") return undefined;
  return status.error ? "error" : status.data;
}

/**
 * Abas de um canal (Geral, Destinatários, Mensagem, Histórico). No WhatsApp, a aba Mensagem também traz as mensagens aos doadores.
 * Remontar ao trocar de canal zera o estado das abas.
 */
export const ChannelPanel: React.FC<{ channel: NotifChannel }> = ({ channel }) => {
  const form = useConfigForm(channel);
  const evolutionConfigured = useEvolutionStatus(channel);
  return (
    <Tabs defaultValue="geral" className="gap-4">
      <TabsList aria-label="Seções de notificações do sistema" className="h-auto flex-wrap">
        <TabsTrigger value="geral" className="h-10 px-4">Geral</TabsTrigger>
        <TabsTrigger value="destinatarios" className="h-10 px-4">Destinatários</TabsTrigger>
        <TabsTrigger value="mensagem" className="h-10 px-4">Mensagem</TabsTrigger>
        <TabsTrigger value="historico" className="h-10 px-4">Histórico</TabsTrigger>
      </TabsList>
      <TabsContent value="geral"><GeralTab form={form} channel={channel} evolutionConfigured={evolutionConfigured} /></TabsContent>
      <TabsContent value="destinatarios"><DestinatariosTab channel={channel} /></TabsContent>
      <TabsContent value="mensagem"><MensagemTab form={form} channel={channel} evolutionConfigured={evolutionConfigured} /></TabsContent>
      <TabsContent value="historico"><HistoricoTab channel={channel} /></TabsContent>
    </Tabs>
  );
};
