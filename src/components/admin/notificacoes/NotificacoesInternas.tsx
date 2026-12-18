import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DestinatariosTab } from "./DestinatariosTab";
import { GeralTab } from "./GeralTab";
import { HistoricoTab } from "./HistoricoTab";
import { MensagemTab } from "./MensagemTab";
import { useConfigForm } from "./useConfigForm";

/** Administração > Notificações internas: aviso por e-mail do estoque sanguíneo crítico (SMTP do sistema). */
export const NotificacoesInternas: React.FC = () => {
  const form = useConfigForm();
  return (
    <Tabs defaultValue="geral" className="gap-4">
      <TabsList aria-label="Seções de notificações internas" className="h-auto flex-wrap">
        <TabsTrigger value="geral" className="h-9 px-4">Geral</TabsTrigger>
        <TabsTrigger value="destinatarios" className="h-9 px-4">Destinatários</TabsTrigger>
        <TabsTrigger value="mensagem" className="h-9 px-4">Mensagem</TabsTrigger>
        <TabsTrigger value="historico" className="h-9 px-4">Histórico</TabsTrigger>
      </TabsList>
      <TabsContent value="geral"><GeralTab form={form} /></TabsContent>
      <TabsContent value="destinatarios"><DestinatariosTab /></TabsContent>
      <TabsContent value="mensagem"><MensagemTab form={form} /></TabsContent>
      <TabsContent value="historico"><HistoricoTab /></TabsContent>
    </Tabs>
  );
};
