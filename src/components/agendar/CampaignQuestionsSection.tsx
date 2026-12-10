import React from "react";
import type { PublicCampaignAnswers, PublicCampaignQuestions } from "@/shared/captacao";
import { campaignMetaKey, campaignSituacaoKey, type FormErrors } from "./agendarLogic";
import { cardCls } from "./styles";

interface ChoiceOption { id: string; label: string; selected: boolean; onSelect: () => void }

const chipCls = (selected: boolean) =>
  `inline-flex h-10 min-w-14 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-bold select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-[#2563EB] ${
    selected ? "border-2 border-[#2563EB] bg-[#EAF1FF] text-[#1D4ED8]" : "border border-[#CBD5E1] bg-white text-slate-800"
  }`;

/** Uma pergunta: fieldset + legend e grupo de chips (radios nativos: setas e foco do teclado funcionam). */
const without = <T,>(rec: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(rec).filter(([k]) => k !== key));

const SKIP_LABEL = "Prefiro não informar";

/** Pergunta opcional: ganha a opção "Prefiro não informar" (limpa a resposta; nada é enviado) e o texto de apoio. */
const ChipQuestion: React.FC<{
  id: string; text: string; required: boolean; options: ChoiceOption[]; error?: string;
  skip: { selected: boolean; onSelect: () => void };
}> = ({ id, text, required, options: choices, error, skip }) => {
  const options = required ? choices : [...choices, { id: "skip", label: SKIP_LABEL, selected: skip.selected, onSelect: skip.onSelect }];
  return (
  <fieldset aria-describedby={error ? `${id}-err` : undefined} aria-invalid={error ? true : undefined} aria-required={required || undefined} className="space-y-2">
    <legend className="text-sm font-bold text-slate-800">
      {text}{required && <span aria-hidden="true"> *</span>}
    </legend>
    {!required && <p className="text-xs text-slate-600">Responder é opcional</p>}
    <div role="radiogroup" aria-label={text} className="flex flex-wrap gap-2">
      {options.map((o, i) => (
        <label key={o.id} className={chipCls(o.selected)}>
          <input
            id={i === 0 ? id : undefined}
            type="radio"
            name={id}
            className="sr-only"
            checked={o.selected}
            aria-invalid={error ? true : undefined}
            onChange={o.onSelect}
          />
          {o.label}
        </label>
      ))}
    </div>
    {error && <p id={`${id}-err`} role="alert" className="text-red-700 text-xs font-bold">{error}</p>}
  </fieldset>
  );
};

interface Props {
  questions: PublicCampaignQuestions;
  value: PublicCampaignAnswers;
  errors: FormErrors;
  onChange: (next: PublicCampaignAnswers) => void;
}

/** "Perguntas da campanha": metas (LISTA / Sim-Não, algumas obrigatórias) e situações prioritárias (Sim/Não, sempre opcionais). */
export const CampaignQuestionsSection: React.FC<Props> = ({ questions, value, errors, onChange }) => {
  // "Prefiro não informar" é uma escolha explícita (só visual): a resposta fica ausente e nada vai ao back.
  const [skipped, setSkipped] = React.useState<ReadonlySet<string>>(new Set());
  const markSkip = (key: string, on: boolean) => setSkipped((prev) => {
    const next = new Set(prev);
    if (on) next.add(key); else next.delete(key);
    return next;
  });
  return (
  <section aria-labelledby="form-campaign-title" className={`${cardCls} p-4 sm:p-5 space-y-4`}>
    <div className="space-y-1">
      <h2 id="form-campaign-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Perguntas da campanha</h2>
      <p className="text-xs text-slate-600">As marcadas com * são obrigatórias.</p>
    </div>
    {questions.metas.map((m) => {
      const key = campaignMetaKey(m.id);
      const current = value.metas[String(m.id)];
      const clear = () => {
        onChange({ ...value, metas: without(value.metas, String(m.id)) });
        markSkip(key, true);
      };
      return (
        <ChipQuestion
          key={key} id={key} text={m.text} required={m.required} error={errors[key]}
          skip={{ selected: skipped.has(key) && current === undefined, onSelect: clear }}
          options={m.options.map((o) => ({
            id: String(o.id), label: o.label, selected: current === o.id,
            onSelect: () => { markSkip(key, false); onChange({ ...value, metas: { ...value.metas, [String(m.id)]: o.id } }); },
          }))}
        />
      );
    })}
    {questions.situacoes.map((s) => {
      const key = campaignSituacaoKey(s.id);
      const current = value.situacoes[String(s.id)];
      const set = (v: boolean) => { markSkip(key, false); onChange({ ...value, situacoes: { ...value.situacoes, [String(s.id)]: v } }); };
      const clear = () => {
        onChange({ ...value, situacoes: without(value.situacoes, String(s.id)) });
        markSkip(key, true);
      };
      return (
        <ChipQuestion
          key={key} id={key} text={s.text} required={false} error={errors[key]}
          skip={{ selected: skipped.has(key) && current === undefined, onSelect: clear }}
          options={[
            { id: "sim", label: "Sim", selected: current === true, onSelect: () => set(true) },
            { id: "nao", label: "Não", selected: current === false, onSelect: () => set(false) },
          ]}
        />
      );
    })}
  </section>
  );
};
