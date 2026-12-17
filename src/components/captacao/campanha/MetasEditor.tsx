import React from "react";
import { Info, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { GOAL_LIMITS as G, META_RESPONSE_TYPES, type MetaResponseType } from "@/shared/captacaoCampanha";
import { cn } from "@/lib/utils";
import { errorCls } from "../fieldStyles";
import {
  extraQuestions, newMeta, newOpcao, newSituacao, withAsk, withResponseType,
  type GoalsForm, type MetaForm, type OpcaoForm, type SituacaoForm,
} from "./campanhaGoals";
import { fieldId } from "./campanhaLogic";

interface MetasEditorProps {
  goals: GoalsForm;
  /** Erros por caminho (`customGoals.metas.0.opcoes.1.nome`), do formulário da campanha ou do servidor. */
  errors: Record<string, string>;
  onChange: (goals: GoalsForm) => void;
}

const TYPE_LABEL: Record<MetaResponseType, string> = { LISTA: "Lista de opções", SIM_NAO: "Sim ou não" };
const labelCls = "text-[12.5px] font-bold text-slate-700";
const hintCls = "text-xs text-slate-600";
const inputCls = (error?: string) => cn("h-10 rounded-[10px] border-slate-200 bg-slate-50 font-semibold", error && "border-red-500");
const card = "flex flex-col gap-3 rounded-xl border border-border bg-white p-3.5";
const ghostBtn = "h-9 rounded-[10px] px-3.5 text-[13px] font-bold";
const MAX_ALVO_DIGITS = String(G.alvoMax).length;

const Err: React.FC<{ id: string; message?: string }> = ({ id, message }) => (message ? <p id={id} className={errorCls}>{message}</p> : null);

/** Interruptor "Perguntar no agendamento" + texto da pergunta (+ obrigatória, só nas metas) + prévia "Como o usuário vê". */
const QuestionFields: React.FC<{
  path: string;
  ask: boolean;
  text: string;
  errors: Record<string, string>;
  onAsk: (v: boolean) => void;
  onText: (v: string) => void;
  required?: { value: boolean; onChange: (v: boolean) => void };
  /** Respostas exibidas na prévia. */
  answers: string[];
}> = ({ path, ask, text, errors, onAsk, onText, required, answers }) => {
  const askPath = `${path}.perguntar`;
  const switchId = fieldId(askPath);
  const textPath = `${path}.perguntaTexto`;
  const textId = fieldId(textPath);
  return (
    <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3">
      <div className="flex items-center gap-2.5">
        <Switch id={switchId} checked={ask} aria-invalid={errors[askPath] ? true : undefined} aria-describedby={errors[askPath] ? `${switchId}-err` : undefined} onCheckedChange={onAsk} />
        <Label htmlFor={switchId} className={labelCls}>Perguntar no agendamento</Label>
      </div>
      <Err id={`${switchId}-err`} message={errors[askPath]} />
      {ask && (
        <>
          <p role="note" className="flex items-start gap-2 text-xs text-slate-600">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Perguntas de saúde servem só para contagem agregada da campanha, nunca para triagem individual.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor={textId} className={labelCls}>Texto da pergunta</Label>
            <Input id={textId} value={text} maxLength={G.perguntaTexto} placeholder="Ex.: Qual é o seu tipo sanguíneo?" aria-invalid={errors[textPath] ? true : undefined}
              aria-describedby={errors[textPath] ? `${textId}-err` : undefined} className={inputCls(errors[textPath])} onChange={(e) => onText(e.target.value)} />
            <Err id={`${textId}-err`} message={errors[textPath]} />
          </div>
          {required && (
            <div className="flex items-center gap-2">
              <Checkbox id={`${fieldId(path)}-obrigatoria`} checked={required.value} onCheckedChange={(v) => required.onChange(v === true)} />
              <Label htmlFor={`${fieldId(path)}-obrigatoria`} className="text-[13px] font-medium text-slate-700">Resposta obrigatória</Label>
            </div>
          )}
          <div className="rounded-[10px] border border-dashed border-slate-300 bg-slate-50 p-3" aria-label="Como o usuário vê">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Como o usuário vê</p>
            <p className="mt-1 text-[13.5px] font-bold text-slate-800">{text.trim() || "Texto da pergunta"}{required?.value ? " *" : ""}</p>
            <p className="mt-1 text-xs text-slate-600">
              Respostas: {answers.length ? answers.join(" · ") : "—"}
            </p>
          </div>
        </>
      )}
    </div>
  );
};

/** Botão pill que alterna a prioridade da opção. */
const PriorityPill: React.FC<{ value: boolean; label: string; onToggle: () => void }> = ({ value, label, onToggle }) => (
  <button type="button" aria-pressed={value} aria-label={`${label}: ${value ? "prioritária" : "normal"} (alternar)`} onClick={onToggle}
    className={cn("h-8 rounded-full border px-3 text-xs font-bold", value ? "border-red-200 bg-red-50 text-red-700" : "border-blue-200 bg-blue-50 text-blue-700")}>
    {value ? "Prioritária" : "Normal"}
  </button>
);

const OptionsTable: React.FC<{
  path: string;
  meta: MetaForm;
  errors: Record<string, string>;
  onChange: (opcoes: OpcaoForm[]) => void;
}> = ({ path, meta, errors, onChange }) => {
  const fixed = meta.tipoResposta === "SIM_NAO";
  const patchAt = (i: number, changes: Partial<OpcaoForm>) => onChange(meta.opcoes.map((o, j) => (j === i ? { ...o, ...changes } : o)));
  return (
    <div className="flex flex-col gap-2">
      <div role="table" aria-label={`Opções de ${meta.nome || "meta"}`} className="flex flex-col gap-1.5">
        <div role="row" className="grid grid-cols-[1fr_88px_112px_36px] items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          <span role="columnheader">Opção</span><span role="columnheader">Meta</span><span role="columnheader">Prioridade</span><span aria-hidden="true" />
        </div>
        {meta.opcoes.map((o, i) => {
          const namePath = `${path}.opcoes.${i}.nome`;
          const metaPath = `${path}.opcoes.${i}.meta`;
          const label = o.nome.trim() || `opção ${i + 1}`;
          return (
            <div key={o.uid} role="row" className="grid grid-cols-[1fr_88px_112px_36px] items-start gap-2">
              <div role="cell">
                {fixed ? (
                  <span className="flex h-10 items-center px-1 text-sm font-bold text-slate-800">{o.nome}</span>
                ) : (
                  <Input id={fieldId(namePath)} aria-label={`Nome da opção ${i + 1}`} value={o.nome} maxLength={G.opcaoNome} placeholder="Ex.: O-"
                    aria-invalid={errors[namePath] ? true : undefined} aria-describedby={errors[namePath] ? `${fieldId(namePath)}-err` : undefined}
                    className={inputCls(errors[namePath])} onChange={(e) => patchAt(i, { nome: e.target.value })} />
                )}
                <Err id={`${fieldId(namePath)}-err`} message={errors[namePath]} />
              </div>
              <div role="cell">
                <Input id={fieldId(metaPath)} inputMode="numeric" aria-label={`Meta de ${label}`} value={o.meta} placeholder="—" maxLength={MAX_ALVO_DIGITS}
                  aria-invalid={errors[metaPath] ? true : undefined} aria-describedby={errors[metaPath] ? `${fieldId(metaPath)}-err` : undefined}
                  className={inputCls(errors[metaPath])} onChange={(e) => patchAt(i, { meta: e.target.value.replace(/\D/g, "") })} />
                <Err id={`${fieldId(metaPath)}-err`} message={errors[metaPath]} />
              </div>
              <div role="cell" className="flex h-10 items-center">
                <PriorityPill value={o.prioritaria} label={label} onToggle={() => patchAt(i, { prioritaria: !o.prioritaria })} />
              </div>
              <div role="cell" className="flex h-10 items-center">
                {!fixed && (
                  <Button type="button" variant="ghost" size="icon" className="size-9 hover:text-red-700" aria-label={`Remover opção ${label}`}
                    onClick={() => onChange(meta.opcoes.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Err id={`${fieldId(`${path}.opcoes`)}-err`} message={errors[`${path}.opcoes`]} />
      {!fixed && (
        <div>
          <Button type="button" variant="outline" className={ghostBtn} disabled={meta.opcoes.length >= G.opcoesMax}
            onClick={() => onChange([...meta.opcoes, newOpcao()])}>
            <Plus aria-hidden="true" /> Adicionar opção
          </Button>
        </div>
      )}
    </div>
  );
};

const MetaCard: React.FC<{
  index: number;
  meta: MetaForm;
  errors: Record<string, string>;
  onChange: (m: MetaForm) => void;
  onRemove: () => void;
}> = ({ index, meta, errors, onChange, onRemove }) => {
  const path = `customGoals.metas.${index}`;
  const nameId = fieldId(`${path}.nome`);
  return (
    <li className={card} aria-label={`Meta ${meta.nome || index + 1}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <Label htmlFor={nameId} className={labelCls}>Nome do campo</Label>
          <Input id={nameId} value={meta.nome} maxLength={G.metaNome} placeholder="Ex.: Tipo sanguíneo" aria-invalid={errors[`${path}.nome`] ? true : undefined}
            aria-describedby={errors[`${path}.nome`] ? `${nameId}-err` : undefined} className={inputCls(errors[`${path}.nome`])}
            onChange={(e) => onChange({ ...meta, nome: e.target.value })} />
          <Err id={`${nameId}-err`} message={errors[`${path}.nome`]} />
        </div>
        <div className="space-y-1.5">
          <span id={`${nameId}-tipo`} className={cn(labelCls, "block")}>Tipo de resposta</span>
          <div role="radiogroup" aria-labelledby={`${nameId}-tipo`} className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5">
            {META_RESPONSE_TYPES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={meta.tipoResposta === t} onClick={() => onChange(withResponseType(meta, t))}
                className={cn("h-9 rounded-[10px] px-3.5 text-[13px] font-bold", meta.tipoResposta === t ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-800")}>
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
        <Button type="button" variant="ghost" size="icon" className="mt-6 size-9 hover:text-red-700" aria-label={`Remover meta ${meta.nome || index + 1}`} onClick={onRemove}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <OptionsTable path={path} meta={meta} errors={errors} onChange={(opcoes) => onChange({ ...meta, opcoes })} />
      <QuestionFields path={path} ask={meta.perguntar} text={meta.perguntaTexto} errors={errors}
        onAsk={(v) => onChange(withAsk(meta, v))} onText={(perguntaTexto) => onChange({ ...meta, perguntaTexto })}
        required={{ value: meta.obrigatoria, onChange: (obrigatoria) => onChange({ ...meta, obrigatoria }) }}
        answers={meta.opcoes.map((o) => o.nome.trim()).filter(Boolean)} />
      <Err id={`${fieldId(`${path}.obrigatoria`)}-err`} message={errors[`${path}.obrigatoria`]} />
    </li>
  );
};

const SituacaoCard: React.FC<{
  index: number;
  situacao: SituacaoForm;
  errors: Record<string, string>;
  onChange: (s: SituacaoForm) => void;
  onRemove: () => void;
}> = ({ index, situacao, errors, onChange, onRemove }) => {
  const path = `customGoals.situacoes.${index}`;
  const nameId = fieldId(`${path}.nome`);
  const metaId = fieldId(`${path}.meta`);
  return (
    <li className={card} aria-label={`Situação ${situacao.nome || index + 1}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[200px] flex-1 space-y-1.5">
          <Label htmlFor={nameId} className={labelCls}>Situação</Label>
          <Input id={nameId} value={situacao.nome} maxLength={G.situacaoNome} placeholder="Ex.: Primeira doação" aria-invalid={errors[`${path}.nome`] ? true : undefined}
            aria-describedby={errors[`${path}.nome`] ? `${nameId}-err` : undefined} className={inputCls(errors[`${path}.nome`])}
            onChange={(e) => onChange({ ...situacao, nome: e.target.value })} />
          <Err id={`${nameId}-err`} message={errors[`${path}.nome`]} />
        </div>
        <div className="w-32 space-y-1.5">
          <Label htmlFor={metaId} className={labelCls}>Meta (opcional)</Label>
          <Input id={metaId} inputMode="numeric" value={situacao.meta} placeholder="—" maxLength={MAX_ALVO_DIGITS} aria-invalid={errors[`${path}.meta`] ? true : undefined}
            aria-describedby={errors[`${path}.meta`] ? `${metaId}-err` : undefined} className={inputCls(errors[`${path}.meta`])}
            onChange={(e) => onChange({ ...situacao, meta: e.target.value.replace(/\D/g, "") })} />
          <Err id={`${metaId}-err`} message={errors[`${path}.meta`]} />
        </div>
        <Button type="button" variant="ghost" size="icon" className="mt-6 size-9 hover:text-red-700" aria-label={`Remover situação ${situacao.nome || index + 1}`} onClick={onRemove}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <QuestionFields path={path} ask={situacao.perguntar} text={situacao.perguntaTexto} errors={errors}
        onAsk={(perguntar) => onChange({ ...situacao, perguntar })} onText={(perguntaTexto) => onChange({ ...situacao, perguntaTexto })}
        answers={["Sim", "Não"]} />
    </li>
  );
};

const BlockHeader: React.FC<{ id: string; title: string; subtitle: string; action: React.ReactNode }> = ({ id, title, subtitle, action }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h4 id={id} className="text-[15px] font-extrabold text-slate-800">{title}</h4>
      <p className={hintCls}>{subtitle}</p>
    </div>
    {action}
  </div>
);

/**
 * Editor das metas personalizadas e das situações prioritárias (assistente e aba Dados): fonte única do estado `GoalsForm`.
 * Cada meta/situação pode virar pergunta no agendamento; a caixa azul lista as perguntas extras que isso gera.
 */
export const MetasEditor: React.FC<MetasEditorProps> = ({ goals, errors, onChange }) => {
  const questions = extraQuestions(goals);
  const setMeta = (i: number, m: MetaForm) => onChange({ ...goals, metas: goals.metas.map((x, j) => (j === i ? m : x)) });
  const setSituacao = (i: number, s: SituacaoForm) => onChange({ ...goals, situacoes: goals.situacoes.map((x, j) => (j === i ? s : x)) });
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="metas-personalizadas-h" className="flex flex-col gap-3">
        <BlockHeader id="metas-personalizadas-h" title="Metas personalizadas" subtitle="Acompanhe quantos participantes a campanha alcança por categoria (ex.: tipo sanguíneo). Servem só de indicador."
          action={(
            <Button type="button" variant="outline" className={ghostBtn} disabled={goals.metas.length >= G.metasMax}
              onClick={() => onChange({ ...goals, metas: [...goals.metas, newMeta()] })}>
              <Plus aria-hidden="true" /> Criar meta
            </Button>
          )} />
        <Err id="campanha-metas-err" message={errors["customGoals.metas"]} />
        {goals.metas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            Nenhuma meta personalizada. Use <strong>Criar meta</strong> para acompanhar uma categoria, como o tipo sanguíneo.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {goals.metas.map((m, i) => (
              <MetaCard key={m.uid} index={i} meta={m} errors={errors} onChange={(next) => setMeta(i, next)}
                onRemove={() => onChange({ ...goals, metas: goals.metas.filter((_, j) => j !== i) })} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="situacoes-prioritarias-h" className="flex flex-col gap-3 border-t border-slate-100 pt-4">
        <BlockHeader id="situacoes-prioritarias-h" title="Situações prioritárias" subtitle="Condições a destacar (ex.: primeira doação). A resposta é sempre Sim ou Não."
          action={(
            <Button type="button" variant="outline" className={ghostBtn} disabled={goals.situacoes.length >= G.situacoesMax}
              onClick={() => onChange({ ...goals, situacoes: [...goals.situacoes, newSituacao()] })}>
              <Plus aria-hidden="true" /> Adicionar situação
            </Button>
          )} />
        <Err id="campanha-situacoes-err" message={errors["customGoals.situacoes"]} />
        {goals.situacoes.length > 0 && (
          <ul className="flex flex-col gap-3">
            {goals.situacoes.map((s, i) => (
              <SituacaoCard key={s.uid} index={i} situacao={s} errors={errors} onChange={(next) => setSituacao(i, next)}
                onRemove={() => onChange({ ...goals, situacoes: goals.situacoes.filter((_, j) => j !== i) })} />
            ))}
          </ul>
        )}
      </section>

      <aside aria-label="Perguntas extras no agendamento" className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-sm text-blue-950">
        <p className="flex items-center gap-2 font-extrabold">
          <MessageSquareText className="size-4 shrink-0" aria-hidden="true" /> Perguntas extras no formulário de agendamento ({questions.length})
        </p>
        {questions.length === 0 ? (
          <p className="flex items-start gap-2 text-[13px]">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Nenhuma por enquanto. Ligue <strong>Perguntar no agendamento</strong> em uma meta ou situação para coletar a resposta de quem agenda.
          </p>
        ) : (
          <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
            {questions.map((q) => (
              <li key={q.uid}>{q.text} <span className="text-blue-800">({q.kind}{q.required ? ", obrigatória" : ""})</span></li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
};
