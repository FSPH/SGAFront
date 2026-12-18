import React from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { Card, helpCls } from "./shared";

/** `null` = consultando; `"error"` = a consulta falhou (não bloqueia nada, só avisa). */
export type EvolutionConfigured = boolean | null | "error";

/** Selo da Evolution API no topo da aba Geral do WhatsApp. Nunca mostra nem pede chave/URL: isso é do servidor. */
export const WhatsAppStatus: React.FC<{ configured: EvolutionConfigured }> = ({ configured }) => (
  <Card>
    {configured === null ? (
      <p role="status" className="text-[13px] font-bold text-slate-700">Verificando a conexão com a Evolution...</p>
    ) : configured === "error" ? (
      <p role="alert" className="flex items-center gap-2 text-sm font-extrabold text-amber-800">
        <TriangleAlert className="size-5" aria-hidden="true" /> Não foi possível verificar a Evolution
      </p>
    ) : configured ? (
      <p role="status" className="flex items-center gap-2 text-sm font-extrabold text-green-700">
        <CheckCircle2 className="size-5" aria-hidden="true" /> Evolution configurada
      </p>
    ) : (
      <p role="alert" className="flex items-center gap-2 text-sm font-extrabold text-amber-800">
        <TriangleAlert className="size-5" aria-hidden="true" /> Evolution não configurada no servidor
      </p>
    )}
    <p className={helpCls}>
      A conexão com a Evolution API é configurada no servidor (variáveis EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE_NAME).
      Esta tela controla só o ritmo e a mensagem.
    </p>
  </Card>
);
