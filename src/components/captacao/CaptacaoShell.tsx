import React from "react";
import { AppShell } from "@/components/layout/AppShell";

interface CaptacaoShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  /** Conteúdo opcional no canto superior direito do cabeçalho (ex.: relógio). */
  actions?: React.ReactNode;
  /** A tela desenha o próprio cabeçalho (edição de agenda e de campanha). */
  hideHeader?: boolean;
}

/** Casca das telas do módulo Captação (mesma casca de todas as telas com menu lateral). */
export const CaptacaoShell: React.FC<CaptacaoShellProps> = (props) => <AppShell {...props} />;
