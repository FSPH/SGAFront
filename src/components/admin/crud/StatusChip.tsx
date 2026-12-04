import React from "react";
import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-[#DCFCE7] text-[#166534]",
  off: "bg-slate-100 text-slate-600",
  info: "bg-[#EAF1FF] text-[#1D4ED8]",
  warn: "bg-[#FFFBEB] text-[#92400E]",
} as const;

/** Chip de situação do protótipo (Ativo, Inativo, Sistema...). */
export const StatusChip: React.FC<{ tone: keyof typeof TONES; children: React.ReactNode; className?: string }> = ({ tone, children, className }) => (
  <span className={cn("inline-flex whitespace-nowrap rounded-full px-[9px] py-[3px] text-[11.5px] font-extrabold", TONES[tone], className)}>{children}</span>
);

/** Chip "Ativo"/"Inativo" (ou "Ativa"/"Inativa"). */
export const ActiveChip: React.FC<{ active: boolean; feminine?: boolean }> = ({ active, feminine }) => (
  <StatusChip tone={active ? "ok" : "off"}>{active ? (feminine ? "Ativa" : "Ativo") : (feminine ? "Inativa" : "Inativo")}</StatusChip>
);
