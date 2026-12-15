/**
 * Exportação CSV de campanhas (puro, sem React). SÓ dados agregados da campanha: nenhuma pessoa, contato ou endereço de
 * parceiro entra aqui (LGPD) — a lista de colunas abaixo é a única fonte do que sai.
 */
import { BLOOD_TYPES, CAMPAIGN_STATUS_LABEL, type CampaignListItem } from "@/shared/captacaoCampanha";
import { campanhaPace } from "./campanhaAlerts";

export type CsvCell = string | number | null | undefined;

const SEPARATOR = ";";
const BOM = "﻿";
const EOL = "\r\n";
/**
 * Texto cujo primeiro caractere "de verdade" (depois de espaços, quebras, controles, NBSP e zero-width) é um gatilho de
 * fórmula em planilhas. Tab/CR iniciais também contam.
 */
const FORMULA_START = /^[\p{Cc}\p{Cf}\p{Z}\s]*[=+\-@]|^[\t\r]/u;

/** Número no formato pt-BR (vírgula decimal); vazio quando ausente ou não finito. */
const numberCell = (n: number): string => (Number.isFinite(n) ? String(n).replace(".", ",") : "");

/**
 * Uma célula pronta para o CSV. Texto é neutralizado contra injeção de fórmula (prefixo `'`); números passam como número
 * (inclusive negativos) e por isso NÃO são prefixados.
 */
export function csvCell(value: CsvCell): string {
  if (value == null) return "";
  let text = typeof value === "number" ? numberCell(value) : value;
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV com BOM UTF-8 (Excel abre acentos certos), separador `;` e quebras CRLF. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return BOM + rows.map((r) => r.map(csvCell).join(SEPARATOR)).join(EOL) + EOL;
}

export const CAMPANHA_CSV_HEADER: readonly string[] = [
  "Nome", "Código", "Situação", "Início", "Fim", "Fuso",
  "Meta de usuários", "Meta de primeira vez (%)", ...BLOOD_TYPES.map((t) => `Meta ${t}`),
  "Agendas", "Agendados", "Compareceram", "Faltaram", "Cancelados",
  "% da meta de usuários", "Taxa de comparecimento (%)", "Ritmo (usuários/dia)", "Necessário por dia restante", "Projeção no fim",
];

const rounded = (n: number | null, digits = 1): number | null => (n === null ? null : Number(n.toFixed(digits)));

/** Linha de dados de uma campanha, na ordem de {@link CAMPANHA_CSV_HEADER}. */
export function campanhaToCsvRow(c: CampaignListItem, now: Date = new Date()): CsvCell[] {
  const { indicators: ind, goalByBloodType } = c;
  const pace = campanhaPace(c, now);
  return [
    c.name, c.campaignCode, CAMPAIGN_STATUS_LABEL[c.effectiveStatus], c.startsOn.slice(0, 10), c.endsOn.slice(0, 10), c.timezone,
    c.goalDonors, c.goalFirstTimePct, ...BLOOD_TYPES.map((t) => goalByBloodType?.[t] ?? null),
    ind.totalAgendas, ind.scheduled, ind.attended, ind.noShow, ind.cancelled,
    ind.progress.donors.pct, pace.attendancePct, rounded(pace.perDay), rounded(pace.neededPerDay), pace.projection,
  ];
}

/** Cabeçalho + uma linha por campanha (detalhe ou itens da lista). */
export function campanhasToCsvRows(items: readonly CampaignListItem[], now: Date = new Date()): CsvCell[][] {
  return [[...CAMPANHA_CSV_HEADER], ...items.map((c) => campanhaToCsvRow(c, now))];
}

/** AAAAMMDD na data LOCAL do usuário (não UTC: à noite no Brasil o UTC já é o dia seguinte). */
const dateStamp = (now: Date) =>
  `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;

/** `campanha-<CODIGO>-AAAAMMDD.csv` (código só com [A-Za-z0-9-_]) ou `campanhas-AAAAMMDD.csv` para a lista. */
export function campanhaCsvFilename(code: string | null, now: Date = new Date()): string {
  const safe = code?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) ?? "";
  return `${safe ? `campanha-${safe}` : "campanhas"}-${dateStamp(now)}.csv`;
}

export const CSV_MIME = "text/csv;charset=utf-8";
