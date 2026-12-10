/**
 * Metas personalizadas e situações prioritárias da campanha (puro, sem React): estado do formulário, conversões para o corpo
 * da API (`customGoals`, replace-all), validação espelhando o back e as perguntas extras que o agendamento público ganha.
 * Metas são só indicadores: nunca bloqueiam agendamento.
 */
import {
  GOAL_LIMITS as G, SIM_NAO_OPTIONS, type CampaignGoals, type CustomGoalsInput, type MetaResponseType,
} from "@/shared/captacaoCampanha";
import { typeNameKey } from "../tipos/tiposLogic";

/** Sugestão de percentual de doadores de primeira vez. */
export const FIRST_TIME_PCT_SUGGESTION = 30;

// ─── Estado do formulário ───────────────────────────────────────────────────

/** `uid` é só a chave React (estável ao reordenar/remover): ids do servidor viram `m12`/`o5`/`s3`, os novos `n1`, `n2`… */
export interface OpcaoForm { uid: string; id: number | null; nome: string; meta: string; prioritaria: boolean }
export interface MetaForm {
  uid: string;
  id: number | null;
  nome: string;
  tipoResposta: MetaResponseType;
  perguntar: boolean;
  perguntaTexto: string;
  obrigatoria: boolean;
  opcoes: OpcaoForm[];
}
export interface SituacaoForm { uid: string; id: number | null; nome: string; meta: string; perguntar: boolean; perguntaTexto: string }
export interface GoalsForm { metas: MetaForm[]; situacoes: SituacaoForm[] }

export const emptyGoalsForm = (): GoalsForm => ({ metas: [], situacoes: [] });

let seq = 0;
const newUid = () => `n${++seq}`;

export const newOpcao = (nome = ""): OpcaoForm => ({ uid: newUid(), id: null, nome, meta: "", prioritaria: false });
export const newSituacao = (): SituacaoForm => ({ uid: newUid(), id: null, nome: "", meta: "", perguntar: false, perguntaTexto: "" });
export const newMeta = (): MetaForm => ({
  uid: newUid(), id: null, nome: "", tipoResposta: "LISTA", perguntar: false, perguntaTexto: "", obrigatoria: false, opcoes: [newOpcao()],
});

const str = (v: number | null | undefined) => (v == null ? "" : String(v));

/** Metas do detalhe -> formulário (uids derivados dos ids: o formulário-base e o editado comparam por valor). */
export function goalsToForm(goals: CampaignGoals | undefined): GoalsForm {
  if (!goals) return emptyGoalsForm();
  return {
    metas: goals.metas.map((m) => ({
      uid: `m${m.id}`, id: m.id, nome: m.nome, tipoResposta: m.tipoResposta, perguntar: m.perguntar, perguntaTexto: m.perguntaTexto ?? "", obrigatoria: m.obrigatoria,
      opcoes: m.opcoes.map((o) => ({ uid: `o${o.id}`, id: o.id, nome: o.nome, meta: str(o.meta), prioritaria: o.prioritaria })),
    })),
    situacoes: goals.situacoes.map((s) => ({ uid: `s${s.id}`, id: s.id, nome: s.nome, meta: str(s.meta), perguntar: s.perguntar, perguntaTexto: s.perguntaTexto ?? "" })),
  };
}

/** Cópia para outra campanha: sem ids (eles pertencem à campanha de origem) e com uids novos. */
export const withoutGoalIds = (g: GoalsForm): GoalsForm => ({
  metas: g.metas.map((m) => ({ ...m, uid: newUid(), id: null, opcoes: m.opcoes.map((o) => ({ ...o, uid: newUid(), id: null })) })),
  situacoes: g.situacoes.map((s) => ({ ...s, uid: newUid(), id: null })),
});

/** Opções fixas Sim/Não, aproveitando as já existentes (mesmo nome, sem acento/caixa) para manter id, alvo e prioridade. */
export function simNaoOptions(current: readonly OpcaoForm[]): OpcaoForm[] {
  return SIM_NAO_OPTIONS.map((nome) => {
    const found = current.find((o) => typeNameKey(o.nome) === typeNameKey(nome));
    return found ? { ...found, nome } : newOpcao(nome);
  });
}

/** Troca o tipo de resposta: Sim/Não fixa as duas opções; Lista mantém as atuais (ou começa com uma linha vazia). */
export function withResponseType(meta: MetaForm, tipoResposta: MetaResponseType): MetaForm {
  if (tipoResposta === meta.tipoResposta) return meta;
  if (tipoResposta === "SIM_NAO") return { ...meta, tipoResposta, opcoes: simNaoOptions(meta.opcoes) };
  return { ...meta, tipoResposta, opcoes: meta.opcoes.length ? meta.opcoes : [newOpcao()] };
}

/** Desligar a pergunta também desliga "resposta obrigatória" (o back recusa obrigatória sem pergunta). */
export const withAsk = (meta: MetaForm, perguntar: boolean): MetaForm => ({ ...meta, perguntar, obrigatoria: perguntar ? meta.obrigatoria : false });

// ─── Corpo da API ───────────────────────────────────────────────────────────

/** Inteiro de dígitos; "" -> null; qualquer outra coisa -> NaN (a validação acusa). */
const parseAlvo = (v: string): number | null => {
  const t = v.trim();
  if (t === "") return null;
  return /^\d+$/.test(t) ? Number(t) : Number.NaN;
};
const alvoOrNull = (v: string): number | null => {
  const n = parseAlvo(v);
  return n === null || Number.isNaN(n) ? null : n;
};
const questionOrNull = (v: string): string | null => v.trim() || null;

/** Formulário -> `customGoals` (lista completa; a ordem do array é a gravada). Assume validação prévia. */
export function goalsToPayload(g: GoalsForm): CustomGoalsInput {
  return {
    metas: g.metas.map((m) => ({
      id: m.id,
      nome: m.nome.trim(),
      tipoResposta: m.tipoResposta,
      perguntar: m.perguntar,
      perguntaTexto: questionOrNull(m.perguntaTexto),
      obrigatoria: m.obrigatoria,
      opcoes: m.opcoes.map((o) => ({ id: o.id, nome: o.nome.trim(), meta: alvoOrNull(o.meta), prioritaria: o.prioritaria })),
    })),
    situacoes: g.situacoes.map((s) => ({ id: s.id, nome: s.nome.trim(), meta: alvoOrNull(s.meta), perguntar: s.perguntar, perguntaTexto: questionOrNull(s.perguntaTexto) })),
  };
}

// ─── Validação (espelha captacaoMetas do back; mesmos caminhos de erro) ─────

const MSG_ALVO = `Inteiro entre 1 e ${G.alvoMax.toLocaleString("pt-BR")}`;

export function validateGoals(g: GoalsForm): Record<string, string> {
  const e: Record<string, string> = {};
  const base = "customGoals";
  const checkAlvo = (path: string, v: string) => {
    const n = parseAlvo(v);
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > G.alvoMax)) e[path] = MSG_ALVO;
  };
  const checkName = (path: string, nome: string, max: number, empty: string) => {
    const t = nome.trim();
    if (!t) e[path] = empty;
    else if (t.length > max) e[path] = `Até ${max} caracteres`;
  };
  const checkQuestion = (path: string, perguntar: boolean, text: string) => {
    const t = text.trim();
    if (perguntar && !t) e[path] = "Informe o texto da pergunta";
    else if (t.length > G.perguntaTexto) e[path] = `Até ${G.perguntaTexto} caracteres`;
  };
  const markRepeated = (names: string[], pathOf: (i: number) => string, message: string) => {
    const keys = names.map(typeNameKey);
    keys.forEach((k, i) => { if (k && keys.indexOf(k) !== i && !e[pathOf(i)]) e[pathOf(i)] = message; });
  };

  if (g.metas.length > G.metasMax) e[`${base}.metas`] = `No máximo ${G.metasMax} metas`;
  if (g.situacoes.length > G.situacoesMax) e[`${base}.situacoes`] = `No máximo ${G.situacoesMax} situações`;

  g.metas.forEach((m, i) => {
    const p = `${base}.metas.${i}`;
    checkName(`${p}.nome`, m.nome, G.metaNome, "Informe o nome do campo");
    checkQuestion(`${p}.perguntaTexto`, m.perguntar, m.perguntaTexto);
    if (m.obrigatoria && !m.perguntar) e[`${p}.obrigatoria`] = "Só vale se a pergunta for exibida no agendamento";
    if (m.opcoes.length > G.opcoesMax) e[`${p}.opcoes`] = `No máximo ${G.opcoesMax} opções`;
    else if (m.tipoResposta === "LISTA" && m.opcoes.length < 1) e[`${p}.opcoes`] = "Informe ao menos uma opção";
    else if (m.tipoResposta === "LISTA" && m.perguntar && m.opcoes.length < 2) e[`${p}.opcoes`] = "Uma pergunta com lista precisa de ao menos duas opções";
    m.opcoes.forEach((o, j) => {
      checkName(`${p}.opcoes.${j}.nome`, o.nome, G.opcaoNome, "Informe o nome da opção");
      checkAlvo(`${p}.opcoes.${j}.meta`, o.meta);
    });
    markRepeated(m.opcoes.map((o) => o.nome), (j) => `${p}.opcoes.${j}.nome`, "Opção repetida");
  });
  markRepeated(g.metas.map((m) => m.nome), (i) => `${base}.metas.${i}.nome`, "Nome repetido");

  g.situacoes.forEach((s, i) => {
    const p = `${base}.situacoes.${i}`;
    checkName(`${p}.nome`, s.nome, G.situacaoNome, "Informe o nome da situação");
    checkAlvo(`${p}.meta`, s.meta);
    checkQuestion(`${p}.perguntaTexto`, s.perguntar, s.perguntaTexto);
  });
  markRepeated(g.situacoes.map((s) => s.nome), (i) => `${base}.situacoes.${i}.nome`, "Nome repetido");
  return e;
}

// ─── Perguntas extras do agendamento ────────────────────────────────────────

export interface ExtraQuestion {
  uid: string;
  text: string;
  /** "Lista de opções", "Sim ou não" (meta) ou "Situação" (marcar Sim/Não). */
  kind: string;
  required: boolean;
}

/** O que o formulário público passa a perguntar (metas e situações com "Perguntar" ligado e texto), na ordem do back. */
export function extraQuestions(g: GoalsForm): ExtraQuestion[] {
  const metas = g.metas.filter((m) => m.perguntar && m.perguntaTexto.trim()).map((m): ExtraQuestion => ({
    uid: m.uid, text: m.perguntaTexto.trim(), kind: m.tipoResposta === "SIM_NAO" ? "Sim ou não" : "Lista de opções", required: m.obrigatoria,
  }));
  const situacoes = g.situacoes.filter((s) => s.perguntar && s.perguntaTexto.trim()).map((s): ExtraQuestion => ({ uid: s.uid, text: s.perguntaTexto.trim(), kind: "Situação", required: false }));
  return [...metas, ...situacoes];
}

// ─── Rascunho (leitura defensiva) ───────────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === "string" ? v.slice(0, max) : null);
const idOf = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isInteger(v) && v > 0 ? v : undefined);

/** Valida o JSON do rascunho e devolve um GoalsForm com uids novos; null se o formato for inválido. Ids nunca vêm do rascunho (campanha nova). */
export function shapeGoalsForm(raw: unknown): GoalsForm | null {
  if (!isRecord(raw) || !Array.isArray(raw.metas) || !Array.isArray(raw.situacoes)) return null;
  if (raw.metas.length > G.metasMax || raw.situacoes.length > G.situacoesMax) return null;
  const metas: MetaForm[] = [];
  for (const m of raw.metas) {
    if (!isRecord(m) || !Array.isArray(m.opcoes) || m.opcoes.length > G.opcoesMax) return null;
    if (m.tipoResposta !== "LISTA" && m.tipoResposta !== "SIM_NAO") return null;
    if (typeof m.perguntar !== "boolean" || typeof m.obrigatoria !== "boolean") return null;
    const nome = text(m.nome, G.metaNome);
    const perguntaTexto = text(m.perguntaTexto, G.perguntaTexto);
    if (nome === null || perguntaTexto === null || idOf(m.id) === undefined) return null;
    const opcoes: OpcaoForm[] = [];
    for (const o of m.opcoes) {
      if (!isRecord(o) || typeof o.prioritaria !== "boolean") return null;
      const oNome = text(o.nome, G.opcaoNome);
      const oMeta = text(o.meta, 6);
      if (oNome === null || oMeta === null || idOf(o.id) === undefined) return null;
      opcoes.push({ uid: newUid(), id: null, nome: oNome, meta: oMeta, prioritaria: o.prioritaria });
    }
    metas.push({ uid: newUid(), id: null, nome, tipoResposta: m.tipoResposta, perguntar: m.perguntar, perguntaTexto, obrigatoria: m.obrigatoria, opcoes });
  }
  const situacoes: SituacaoForm[] = [];
  for (const s of raw.situacoes) {
    if (!isRecord(s) || typeof s.perguntar !== "boolean") return null;
    const nome = text(s.nome, G.situacaoNome);
    const meta = text(s.meta, 6);
    const perguntaTexto = text(s.perguntaTexto, G.perguntaTexto);
    if (nome === null || meta === null || perguntaTexto === null || idOf(s.id) === undefined) return null;
    situacoes.push({ uid: newUid(), id: null, nome, meta, perguntar: s.perguntar, perguntaTexto });
  }
  return { metas, situacoes };
}
