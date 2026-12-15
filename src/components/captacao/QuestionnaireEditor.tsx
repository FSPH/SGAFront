import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDirtyReport } from "./useDirtyReport";
import { AlertTriangle, ArrowDown, ArrowUp, Ban, CheckCircle2, ExternalLink, FileEdit, Plus, Save, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChartCard } from "@/components/analytics/ChartCard";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { useAlert } from "@/hooks/useAlert";
import { formatDateTime } from "@/lib/format";
import { captacaoService } from "@/services/captacaoService";
import {
  CHOICE_TYPES, DEFAULT_RULE_ACTION, LIMITS, OPERATOR_LABEL, OPERATORS_BY_TYPE, QUESTION_TYPE_LABEL, QUESTION_TYPES, RULE_ACTIONS, RULE_ACTION_LABEL,
  type QuestionnaireState, type QuestionType, type RuleAction, type RuleOperator,
} from "@/shared/captacao";
import {
  ADMIN_CONSENT_HREF, apiFields, consentErrorMessage, draftToInput, emptyQuestion, errorMessage, keyFromText, moveItem, nextUid, questionnaireToDraft, validateQuestionnaire,
  type QuestionDraft, type QuestionnaireDraft, type RuleDraft,
} from "./captacaoLogic";
import { errorCls, fieldCls, hintCls, smallLabelCls } from "./fieldStyles";

interface QuestionnaireEditorProps {
  agendaId: number;
  /**
   * Agenda ACTIVE e consentimento de saúde GLOBAL vazio: o back recusa publicar
   * (400 fields.healthConsentText). O botão fica desabilitado com a explicação e o atalho para Admin > Configurações.
   */
  healthConsentMissing?: boolean;
  /** Depois de publicar (a agenda passa a ter questionário publicado). */
  onPublished?: () => void;
  /** Avisa o pai quando o rascunho local tem alterações não salvas. */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Triagem versionada: edita-se o rascunho; "Publicar" o transforma em nova versão imutável usada pelos
 * novos agendamentos. As regras (inelegibilidade ou alerta) nunca são expostas ao público.
 */
export const QuestionnaireEditor: React.FC<QuestionnaireEditorProps> = ({ agendaId, healthConsentMissing = false, onPublished, onDirtyChange }) => {
  const [state, setState] = useState<QuestionnaireState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<QuestionnaireDraft>({ title: "", questions: [], rules: [] });
  /** Perguntas cuja chave foi editada à mão (não é mais sugerida pelo texto). */
  const [keyTouched, setKeyTouched] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const { showAlert, confirm, alertModal } = useAlert();
  useDirtyReport(dirty, onDirtyChange);

  const applyState = useCallback((s: QuestionnaireState) => {
    setState(s);
    const base = questionnaireToDraft(s.draft ?? s.published);
    setDraft(base);
    setKeyTouched(new Set(base.questions.map((q) => q.uid)));
    setDirty(false);
    setShowErrors(false);
    setServerErrors({});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      applyState(await captacaoService.getQuestionnaire(agendaId));
    } catch (e) {
      setLoadError(errorMessage(e, "Não foi possível carregar o questionário."));
    } finally {
      setLoading(false);
    }
  }, [agendaId, applyState]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load(); }, [load]);

  const errors = useMemo(() => validateQuestionnaire(draft), [draft]);
  const hasErrors = Object.keys(errors).length > 0;
  const err = (path: string) => (showErrors ? errors[path] : undefined) ?? serverErrors[path];

  const update = (fn: (d: QuestionnaireDraft) => QuestionnaireDraft) => {
    setDraft(fn);
    setDirty(true);
    setServerErrors({});
  };
  const patchQuestion = (uid: string, p: Partial<QuestionDraft>) =>
    update((d) => ({ ...d, questions: d.questions.map((q) => (q.uid === uid ? { ...q, ...p } : q)) }));
  const patchRule = (uid: string, p: Partial<RuleDraft>) =>
    update((d) => ({ ...d, rules: d.rules.map((r) => (r.uid === uid ? { ...r, ...p } : r)) }));

  const onTextChange = (q: QuestionDraft, text: string) =>
    patchQuestion(q.uid, keyTouched.has(q.uid) ? { text } : { text, key: keyFromText(text) });

  const onTypeChange = (q: QuestionDraft, type: QuestionType) => {
    const isChoice = CHOICE_TYPES.includes(type);
    const opcoes = isChoice
      ? q.opcoes.length ? q.opcoes : [{ value: "opcao_1", label: "" }, { value: "opcao_2", label: "" }]
      : [];
    update((d) => ({
      ...d,
      questions: d.questions.map((x) => (x.uid === q.uid ? { ...x, type, opcoes } : x)),
      // Regras da pergunta voltam ao padrão compatível com o novo tipo.
      rules: d.rules.map((r) => (r.questionUid === q.uid ? { ...r, operator: "EQ", value: type === "BOOLEAN" ? "true" : "", values: [] } : r)),
    }));
  };

  const removeQuestion = (uid: string) =>
    update((d) => ({ ...d, questions: d.questions.filter((q) => q.uid !== uid), rules: d.rules.filter((r) => r.questionUid !== uid) }));

  const addRule = () => {
    const q = draft.questions[0];
    if (!q) return;
    update((d) => ({
      ...d,
      rules: [...d.rules, { uid: nextUid("r"), questionUid: q.uid, operator: "EQ", value: q.type === "BOOLEAN" ? "true" : "", values: [], description: "", action: DEFAULT_RULE_ACTION }],
    }));
  };

  const save = async () => {
    setShowErrors(true);
    if (hasErrors) {
      showAlert({ title: "Revise o questionário", description: "Há campos com erro destacados no formulário.", type: "warning" });
      return;
    }
    setBusy("save");
    try {
      await captacaoService.saveQuestionnaire(agendaId, draftToInput(draft));
      applyState(await captacaoService.getQuestionnaire(agendaId));
      showAlert({ title: "Rascunho salvo", description: "O rascunho ainda não vale para o público. Publique quando estiver pronto.", type: "success" });
    } catch (e) {
      setServerErrors(apiFields(e));
      showAlert({ title: "Não foi possível salvar", description: errorMessage(e), type: "error" });
    } finally {
      setBusy(null);
    }
  };

  const publish = () => {
    confirm(
      "Publicar questionário?",
      "A nova versão passa a valer imediatamente para os próximos agendamentos e a versão publicada atual será arquivada. Agendamentos já feitos mantêm a versão em que foram respondidos.",
      async () => {
        setBusy("publish");
        try {
          await captacaoService.publishQuestionnaire(agendaId);
          applyState(await captacaoService.getQuestionnaire(agendaId));
          showAlert({ title: "Questionário publicado", description: "A nova versão já está valendo.", type: "success" });
          onPublished?.();
        } catch (e) {
          showAlert({
            title: "Não foi possível publicar",
            description: consentErrorMessage(e) ?? errorMessage(e),
            type: "error",
          });
        } finally {
          setBusy(null);
        }
      },
      "Publicar",
    );
  };

  const published = state?.published ?? null;
  const savedDraft = state?.draft ?? null;
  const canPublish = !!savedDraft && !dirty && busy === null && !healthConsentMissing;

  return (
    <AsyncBlock loading={loading} error={loadError} onRetry={load} skeletonClassName="h-64">
      <div className="space-y-4">
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/75 p-3 text-sm">
          {published ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Publicado v{published.version}
              {published.publishedAt ? ` em ${formatDateTime(published.publishedAt)}` : ""}
            </span>
          ) : (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-black text-slate-700">Nenhuma versão publicada</span>
          )}
          {savedDraft && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-black text-amber-900">
              <FileEdit className="w-3.5 h-3.5" aria-hidden="true" /> Rascunho v{savedDraft.version} não publicado
            </span>
          )}
          {dirty && <span className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-black text-blue-800">Alterações não salvas</span>}
          {!savedDraft && published && !dirty && <span className="text-xs text-slate-600">Editar e salvar cria um novo rascunho a partir da versão publicada.</span>}
        </div>

        <ChartCard title="Questionário de triagem" description={`Até ${LIMITS.questionsMax} perguntas. A ordem aqui é a ordem exibida ao doador.`}
          actions={
            <Button type="button" variant="outline" size="sm" disabled={draft.questions.length >= LIMITS.questionsMax}
              onClick={() => update((d) => ({ ...d, questions: [...d.questions, emptyQuestion()] }))}>
              <Plus aria-hidden="true" /> Adicionar pergunta
            </Button>
          }>
          <div className="max-w-md">
            <label htmlFor="q-title" className={smallLabelCls}>Título (opcional)</label>
            <input id="q-title" className={fieldCls} value={draft.title} maxLength={200} placeholder="Ex.: Triagem prévia"
              onChange={(e) => update((d) => ({ ...d, title: e.target.value }))} />
          </div>
          {err("perguntas") && <p role="alert" className={errorCls}>{err("perguntas")}</p>}
          {draft.questions.length === 0 ? (
            <p className="text-sm text-slate-600">Nenhuma pergunta. Use &quot;Adicionar pergunta&quot; para começar.</p>
          ) : (
            <ol className="space-y-3">
              {draft.questions.map((q, i) => (
                <QuestionItem key={q.uid} q={q} index={i} total={draft.questions.length} err={err}
                  onText={(t) => onTextChange(q, t)}
                  onKey={(k) => { setKeyTouched((s) => new Set(s).add(q.uid)); patchQuestion(q.uid, { key: k }); }}
                  onPatch={(p) => patchQuestion(q.uid, p)}
                  onType={(t) => onTypeChange(q, t)}
                  onMove={(delta) => update((d) => ({ ...d, questions: moveItem(d.questions, i, delta) }))}
                  onRemove={() => removeQuestion(q.uid)} />
              ))}
            </ol>
          )}
        </ChartCard>

        <ChartCard title="Regras"
          description="Cada regra define o que acontece quando é atendida: tornar o agendamento inelegível (ele é recusado com uma mensagem genérica e nada é gravado) ou gerar um alerta (o agendamento segue e a equipe é avisada). As regras não são exibidas ao público."
          actions={
            <Button type="button" variant="outline" size="sm" disabled={draft.questions.length === 0 || draft.rules.length >= LIMITS.rulesMax} onClick={addRule}>
              <Ban aria-hidden="true" /> Adicionar regra
            </Button>
          }>
          {draft.rules.length === 0 ? (
            <p className="text-sm text-slate-600">Nenhuma regra: qualquer resposta permite agendar.</p>
          ) : (
            <ul className="space-y-2">
              {draft.rules.map((r, i) => (
                <RuleItem key={r.uid} rule={r} index={i} questions={draft.questions} err={err}
                  onPatch={(p) => patchRule(r.uid, p)}
                  onRemove={() => update((d) => ({ ...d, rules: d.rules.filter((x) => x.uid !== r.uid) }))} />
              ))}
            </ul>
          )}
        </ChartCard>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={save} disabled={busy !== null || (!dirty && !!savedDraft)} className="min-h-[44px] sm:min-h-9">
            <Save aria-hidden="true" /> {busy === "save" ? "Salvando…" : "Salvar rascunho"}
          </Button>
          <Button type="button" variant="outline" onClick={publish} disabled={!canPublish} aria-describedby="publish-hint" className="min-h-[44px] sm:min-h-9">
            <Send aria-hidden="true" /> {busy === "publish" ? "Publicando…" : "Publicar"}
          </Button>
          <p id="publish-hint" className="text-xs text-slate-600">
            {dirty
              ? "Salve o rascunho antes de publicar."
              : !savedDraft
                ? "Não há rascunho pendente para publicar."
                : healthConsentMissing
                  ? "Publicação bloqueada: falta o consentimento de dados de saúde global (Admin > Configurações)."
                  : "O rascunho salvo está pronto para publicação."}
          </p>
        </div>
        {healthConsentMissing && (
          <div role="note" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                O <strong>consentimento de dados de saúde global</strong> ainda não foi preenchido. O doador precisa aceitá-lo para responder à
                triagem, por isso a publicação fica bloqueada até um administrador preencher o texto em Admin &gt; Configurações. Você pode salvar o rascunho normalmente.
              </span>
            </p>
            <a href={ADMIN_CONSENT_HREF} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-9 shrink-0 rounded-lg border border-amber-400 bg-white px-3 text-sm font-bold text-amber-900 hover:bg-amber-100">
              <ExternalLink className="w-4 h-4" aria-hidden="true" /> Abrir Configurações (nova aba)
            </a>
          </div>
        )}
        {alertModal}
      </div>
    </AsyncBlock>
  );
};

// ─── Pergunta ───────────────────────────────────────────────────────────────

interface QuestionItemProps {
  q: QuestionDraft;
  index: number;
  total: number;
  err: (path: string) => string | undefined;
  onText: (text: string) => void;
  onKey: (key: string) => void;
  onPatch: (p: Partial<QuestionDraft>) => void;
  onType: (t: QuestionType) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
}

const FieldErr: React.FC<{ id: string; msg?: string }> = ({ id, msg }) => (msg ? <p id={id} className={errorCls}>{msg}</p> : null);

const QuestionItem: React.FC<QuestionItemProps> = ({ q, index: i, total, err, onText, onKey, onPatch, onType, onMove, onRemove }) => {
  const isChoice = CHOICE_TYPES.includes(q.type);
  const n = i + 1;
  const textErr = err(`perguntas.${i}.text`);
  const keyErr = err(`perguntas.${i}.key`);
  const optErr = err(`perguntas.${i}.opcoes`);
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3">
      <fieldset className="space-y-3">
        <legend className="sr-only">Pergunta {n}</legend>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-slate-600" aria-hidden="true">Pergunta {n}</span>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9" disabled={i === 0}
              aria-label={`Mover pergunta ${n} para cima`} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9" disabled={i === total - 1}
              aria-label={`Mover pergunta ${n} para baixo`} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9 text-slate-600 hover:text-red-700"
              aria-label={`Remover pergunta ${n}`} onClick={onRemove}><Trash2 aria-hidden="true" /></Button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label htmlFor={`q-text-${q.uid}`} className={smallLabelCls}>Texto da pergunta {n}</label>
            <input id={`q-text-${q.uid}`} className={fieldCls} value={q.text} maxLength={500} aria-invalid={!!textErr}
              aria-describedby={textErr ? `q-text-${q.uid}-err` : undefined} onChange={(e) => onText(e.target.value)} />
            <FieldErr id={`q-text-${q.uid}-err`} msg={textErr} />
          </div>
          <div>
            <label htmlFor={`q-type-${q.uid}`} className={smallLabelCls}>Tipo de resposta</label>
            <select id={`q-type-${q.uid}`} className={fieldCls} value={q.type} onChange={(e) => onType(e.target.value as QuestionType)}>
              {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABEL[t]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`q-key-${q.uid}`} className={smallLabelCls}>Chave técnica</label>
            <input id={`q-key-${q.uid}`} className={`${fieldCls} font-mono`} value={q.key} maxLength={50} aria-invalid={!!keyErr}
              aria-describedby={`q-key-${q.uid}-hint${keyErr ? ` q-key-${q.uid}-err` : ""}`} onChange={(e) => onKey(e.target.value.toLowerCase())} />
            <p id={`q-key-${q.uid}-hint`} className={hintCls}>Identifica a resposta; evite mudar após publicar.</p>
            <FieldErr id={`q-key-${q.uid}-err`} msg={keyErr} />
          </div>
          <div className="md:col-span-2">
            <label htmlFor={`q-help-${q.uid}`} className={smallLabelCls}>Texto de ajuda (opcional)</label>
            <input id={`q-help-${q.uid}`} className={fieldCls} value={q.helpText} maxLength={1000} onChange={(e) => onPatch({ helpText: e.target.value })} />
          </div>
        </div>
        <div className="flex items-center gap-2 min-h-[44px] sm:min-h-9">
          <Checkbox id={`q-req-${q.uid}`} checked={q.required} onCheckedChange={(v) => onPatch({ required: v === true })} />
          <label htmlFor={`q-req-${q.uid}`} className="text-sm font-bold text-slate-700">Resposta obrigatória</label>
        </div>
        {isChoice && (
          <div className="space-y-2" role="group" aria-label={`Opções da pergunta ${n}`}>
            <span className={smallLabelCls} aria-hidden="true">Opções</span>
            {q.opcoes.map((o, oi) => (
              <div key={oi} className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[160px]">
                  <label htmlFor={`q-opt-label-${q.uid}-${oi}`} className="sr-only">Rótulo da opção {oi + 1}</label>
                  <input id={`q-opt-label-${q.uid}-${oi}`} className={fieldCls} value={o.label} maxLength={200} placeholder={`Rótulo da opção ${oi + 1}`}
                    onChange={(e) => onPatch({ opcoes: q.opcoes.map((x, xi) => (xi === oi ? { ...x, label: e.target.value } : x)) })} />
                </div>
                <div className="w-40">
                  <label htmlFor={`q-opt-value-${q.uid}-${oi}`} className="sr-only">Valor da opção {oi + 1}</label>
                  <input id={`q-opt-value-${q.uid}-${oi}`} className={`${fieldCls} font-mono`} value={o.value} maxLength={100} placeholder="valor"
                    onChange={(e) => onPatch({ opcoes: q.opcoes.map((x, xi) => (xi === oi ? { ...x, value: e.target.value } : x)) })} />
                </div>
                <Button type="button" variant="ghost" size="icon" className="min-h-[44px] min-w-[44px] sm:min-h-9 sm:min-w-9 text-slate-600 hover:text-red-700"
                  aria-label={`Remover opção ${oi + 1} da pergunta ${n}`} onClick={() => onPatch({ opcoes: q.opcoes.filter((_, xi) => xi !== oi) })}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" disabled={q.opcoes.length >= LIMITS.optionsMax}
              onClick={() => onPatch({ opcoes: [...q.opcoes, { value: `opcao_${q.opcoes.length + 1}`, label: "" }] })}>
              <Plus aria-hidden="true" /> Adicionar opção
            </Button>
            {optErr && <p role="alert" className={errorCls}>{optErr}</p>}
          </div>
        )}
      </fieldset>
    </li>
  );
};

// ─── Regra ──────────────────────────────────────────────────────────────────

interface RuleItemProps {
  rule: RuleDraft;
  index: number;
  questions: QuestionDraft[];
  err: (path: string) => string | undefined;
  onPatch: (p: Partial<RuleDraft>) => void;
  onRemove: () => void;
}

const RuleItem: React.FC<RuleItemProps> = ({ rule, index: i, questions, err, onPatch, onRemove }) => {
  const q = questions.find((x) => x.uid === rule.questionUid);
  const n = i + 1;
  const operators = q ? OPERATORS_BY_TYPE[q.type] : [];
  const valueErr = err(`regras.${i}.value`) ?? err(`regras.${i}.operator`) ?? err(`regras.${i}.perguntaKey`);
  const valueId = `r-value-${rule.uid}`;
  const describedBy = valueErr ? `${valueId}-err` : undefined;

  const valueControl = () => {
    if (!q) return null;
    const isChoice = CHOICE_TYPES.includes(q.type);
    if (rule.operator === "IN" && isChoice) {
      return (
        <div role="group" aria-label={`Valores da regra ${n}`} aria-describedby={describedBy} className="flex flex-wrap gap-3">
          {q.opcoes.map((o) => {
            const id = `${valueId}-${o.value}`;
            return (
              <span key={o.value} className="flex items-center gap-1.5 min-h-[44px] sm:min-h-9">
                <Checkbox id={id} checked={rule.values.includes(o.value)}
                  onCheckedChange={(v) => onPatch({ values: v === true ? [...rule.values, o.value] : rule.values.filter((x) => x !== o.value) })} />
                <label htmlFor={id} className="text-sm text-slate-700">{o.label || o.value}</label>
              </span>
            );
          })}
        </div>
      );
    }
    if (q.type === "BOOLEAN") {
      return (
        <select id={valueId} className={fieldCls} value={rule.value} aria-invalid={!!valueErr} aria-describedby={describedBy} onChange={(e) => onPatch({ value: e.target.value })}>
          <option value="true">Sim</option>
          <option value="false">Não</option>
        </select>
      );
    }
    if (isChoice) {
      return (
        <select id={valueId} className={fieldCls} value={rule.value} aria-invalid={!!valueErr} aria-describedby={describedBy} onChange={(e) => onPatch({ value: e.target.value })}>
          <option value="">Escolha…</option>
          {q.opcoes.map((o) => <option key={o.value} value={o.value}>{o.label || o.value}</option>)}
        </select>
      );
    }
    return (
      <input id={valueId} className={fieldCls} value={rule.value} inputMode={q.type === "NUMBER" ? "decimal" : undefined}
        placeholder={rule.operator === "IN" ? "valores separados por vírgula" : q.type === "NUMBER" ? "ex.: 50" : "texto exato"}
        aria-invalid={!!valueErr} aria-describedby={describedBy} onChange={(e) => onPatch({ value: e.target.value })} />
    );
  };

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3">
      <fieldset className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_auto] gap-2 items-end">
        <legend className="sr-only">Regra {n}</legend>
        <div>
          <label htmlFor={`r-q-${rule.uid}`} className={smallLabelCls}>Se a resposta de</label>
          <select id={`r-q-${rule.uid}`} className={fieldCls} value={rule.questionUid}
            onChange={(e) => {
              const nq = questions.find((x) => x.uid === e.target.value);
              onPatch({ questionUid: e.target.value, operator: "EQ", value: nq?.type === "BOOLEAN" ? "true" : "", values: [] });
            }}>
            {questions.map((x, xi) => <option key={x.uid} value={x.uid}>{`${xi + 1}. ${x.text || x.key || "(sem texto)"}`}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`r-op-${rule.uid}`} className={smallLabelCls}>Condição</label>
          <select id={`r-op-${rule.uid}`} className={fieldCls} value={rule.operator}
            onChange={(e) => onPatch({ operator: e.target.value as RuleOperator, value: q?.type === "BOOLEAN" ? "true" : "", values: [] })}>
            {operators.map((op) => <option key={op} value={op}>{OPERATOR_LABEL[op]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={valueId} className={smallLabelCls}>Valor</label>
          {valueControl()}
          <FieldErr id={`${valueId}-err`} msg={valueErr} />
        </div>
        <div>
          <label htmlFor={`r-action-${rule.uid}`} className={smallLabelCls}>Então</label>
          <select id={`r-action-${rule.uid}`} className={fieldCls} value={rule.action}
            onChange={(e) => onPatch({ action: e.target.value as RuleAction })}>
            {RULE_ACTIONS.map((a) => <option key={a} value={a}>{RULE_ACTION_LABEL[a]}</option>)}
          </select>
        </div>
        <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9 text-slate-600 hover:text-red-700" aria-label={`Remover regra ${n}`} onClick={onRemove}>
          <Trash2 aria-hidden="true" /> Remover
        </Button>
        <div className="md:col-span-5">
          <label htmlFor={`r-desc-${rule.uid}`} className={smallLabelCls}>Descrição interna (não exibida ao doador)</label>
          <input id={`r-desc-${rule.uid}`} className={fieldCls} value={rule.description} maxLength={300}
            placeholder="Ex.: peso mínimo de 50 kg" onChange={(e) => onPatch({ description: e.target.value })} />
        </div>
      </fieldset>
    </li>
  );
};
