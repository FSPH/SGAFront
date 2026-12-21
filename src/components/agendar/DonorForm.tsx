import React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { maskCPF, maskPhone } from "@/lib/masks";
import { FormattedText } from "@/lib/safeMarkdown";
import { LIMITS, type PublicAgenda, type PublicQuestion } from "@/shared/captacao";
import {
  emailMode, fieldMode, needsGuardian, profileSaveStatus, questionErrorKey, todayInTz, type FormErrors, type FormState,
} from "./agendarLogic";
import { AptidaoTempoAviso } from "./AptidaoTempoAviso";
import { CampaignQuestionsSection } from "./CampaignQuestionsSection";
import { usePublicPage } from "./PublicPageContext";
import { cardCls, focusRing, inputCls, labelCls } from "./styles";
import { useAptidaoTempo } from "./useAptidaoTempo";

interface DonorFormProps {
  agenda: PublicAgenda;
  form: FormState;
  errors: FormErrors;
  /** Dia do horário escolhido ("YYYY-MM-DD"): a idade e o responsável dependem dele. */
  slotDate: string;
  onChange: (patch: Partial<FormState>) => void;
  /** Widget de CAPTCHA (só quando a agenda exige). */
  captcha?: React.ReactNode;
}

/** Texto do cadastro (a redação jurídica final será aprovada depois: troque só aqui). */
const PROFILE_TEXT = {
  title: "Cadastro para próximos agendamentos",
  label: "Guardar meus dados para agilizar próximos agendamentos",
  body: "Se você marcar, guardamos nome, e-mail, CPF, telefone e data de nascimento até você pedir a exclusão (sem prazo definido). "
    + "O cadastro só é salvo depois que você confirmar o agendamento pelo link enviado ao seu e-mail, e vale apenas para maiores de 18 anos. "
    + "Para preencher o formulário nas próximas vezes, pedimos um código enviado ao seu e-mail. Nunca guardamos suas respostas de triagem. "
    + "Você pode apagar o cadastro quando quiser, em \"Já agendou antes?\" nesta página ou na consulta do agendamento.",
  notes: {
    "no-birth-field": "Esta agenda não pede data de nascimento, por isso seu cadastro não será guardado.",
    "need-identity": "Informe CPF e e-mail para que o cadastro possa ser guardado; sem eles ele não será guardado.",
    "need-birth": "Informe sua data de nascimento (maior de 18 anos) para que o cadastro possa ser guardado.",
    minor: "O cadastro só é guardado para maiores de 18 anos; com a data informada ele não será guardado.",
  },
} as const;

const err = (id: string, msg?: string) =>
  msg ? <p id={`${id}-err`} role="alert" className="text-red-700 text-xs font-bold mt-1">{msg}</p> : null;

const describedBy = (id: string, msg?: string, hint?: boolean) =>
  [msg ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;

interface TextFieldProps {
  id: string;
  label: string;
  required: boolean;
  value: string;
  error?: string;
  hint?: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  maxLength?: number;
  max?: string;
  onChange: (v: string) => void;
}

export const TextField: React.FC<TextFieldProps> = ({ id, label, required, value, error, hint, type = "text", inputMode, autoComplete, maxLength, max, onChange }) => (
  <div>
    <label htmlFor={id} className={labelCls}>
      {label}{required ? <span aria-hidden="true" className="text-red-700"> *</span> : <span className="font-normal text-slate-600"> (opcional)</span>}
    </label>
    <input
      id={id}
      name={id}
      type={type}
      inputMode={inputMode}
      autoComplete={autoComplete}
      maxLength={maxLength}
      max={max}
      value={value}
      required={required}
      aria-required={required}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, Boolean(hint))}
      className={inputCls}
      onChange={(e) => onChange(e.target.value)}
    />
    {hint && <p id={`${id}-hint`} className="text-xs text-slate-600 mt-1">{hint}</p>}
    {err(id, error)}
  </div>
);

const ConsentCheck: React.FC<{
  id: string; checked: boolean; onChange: (v: boolean) => void; error?: string; title: string; text: string | null; label: string;
}> = ({ id, checked, onChange, error, title, text, label }) => (
  <div className="space-y-2">
    <p className="text-sm font-black text-slate-700">{title}</p>
    {text && (
      <div
        tabIndex={0}
        role="region"
        aria-label={title}
        className={`max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 ${focusRing}`}
      >
        <FormattedText text={text} allowLinks />
      </div>
    )}
    <label htmlFor={id} className="flex items-start gap-3 min-h-[44px] cursor-pointer text-sm text-slate-800">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className="mt-0.5 size-5 border-slate-400"
      />
      <span>{label}</span>
    </label>
    {err(id, error)}
  </div>
);

const Question: React.FC<{
  q: PublicQuestion; value: string | string[] | undefined; error?: string; onChange: (v: string | string[]) => void;
}> = ({ q, value, error, onChange }) => {
  const id = `q-${q.key}`;
  const label = (
    <>
      {q.text}{q.required ? <span aria-hidden="true" className="text-red-700"> *</span> : <span className="font-normal text-slate-600"> (opcional)</span>}
    </>
  );
  const help = q.helpText ? <p id={`${id}-hint`} className="text-xs text-slate-600 mt-1">{q.helpText}</p> : null;
  const dby = describedBy(id, error, Boolean(q.helpText));

  if (q.type === "TEXT") {
    return (
      <div>
        <label htmlFor={id} className={labelCls}>{label}</label>
        <textarea
          id={id} rows={3} maxLength={LIMITS.textAnswerMax} value={typeof value === "string" ? value : ""}
          aria-invalid={error ? true : undefined} aria-describedby={dby}
          className={`${inputCls} py-2`} onChange={(e) => onChange(e.target.value)}
        />
        {help}{err(id, error)}
      </div>
    );
  }
  if (q.type === "NUMBER") {
    return (
      <div>
        <label htmlFor={id} className={labelCls}>{label}</label>
        <input
          id={id} type="number" inputMode="decimal" value={typeof value === "string" ? value : ""}
          aria-invalid={error ? true : undefined} aria-describedby={dby}
          className={inputCls} onChange={(e) => onChange(e.target.value)}
        />
        {help}{err(id, error)}
      </div>
    );
  }
  if (q.type === "MULTI_CHOICE") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <fieldset aria-describedby={dby} aria-invalid={error ? true : undefined}>
        <legend className={labelCls}>{label}</legend>
        {help}
        <div className="space-y-1">
          {q.opcoes.map((o) => (
            <label key={o.value} className="flex items-center gap-3 min-h-[44px] text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox" className="size-5 accent-emerald-700" checked={selected.includes(o.value)}
                onChange={(e) => onChange(e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))}
              />
              {o.label}
            </label>
          ))}
        </div>
        {err(id, error)}
      </fieldset>
    );
  }
  const options = q.type === "BOOLEAN" ? [{ value: "true", label: "Sim" }, { value: "false", label: "Não" }] : q.opcoes;
  return (
    <fieldset aria-describedby={dby} aria-invalid={error ? true : undefined}>
      <legend className={labelCls}>{label}</legend>
      {help}
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-3 min-h-[44px] text-sm text-slate-800 cursor-pointer">
            <input
              type="radio" name={id} className="size-5 accent-emerald-700" checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
      {err(id, error)}
    </fieldset>
  );
};

/** Formulário dinâmico do doador conforme a política pública da agenda (campos, e-mail, questionário, consentimentos). */
export const DonorForm: React.FC<DonorFormProps> = ({ agenda, form, errors, slotDate, onChange, captcha }) => {
  const { page } = usePublicPage();
  const em = emailMode(agenda);
  const phone = fieldMode(agenda, "phone");
  const cpf = fieldMode(agenda, "cpf");
  const birth = fieldMode(agenda, "birthDate");
  const guardian = needsGuardian(agenda, form.birthDate, slotDate);
  const profileStatus = profileSaveStatus(agenda, form, slotDate);
  const profileNote = profileStatus === "ok" ? "" : PROFILE_TEXT.notes[profileStatus];
  const aptidao = useAptidaoTempo({ name: form.name, birthDate: birth ? form.birthDate : "", cpf: form.cpf, cpfField: Boolean(cpf) });

  return (
    <div className="space-y-5">
      <section aria-labelledby="form-donor-title" className={`${cardCls} p-4 sm:p-5 space-y-4`}>
        <h2 id="form-donor-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Seus dados</h2>
        <TextField id="donor-name" label="Nome completo" required value={form.name} error={errors.name} autoComplete="name" maxLength={120} onChange={(v) => onChange({ name: v })} />
        {em !== "OFF" && (
          <TextField
            id="donor-email" label="E-mail" required={em === "REQUIRED"} type="email" inputMode="email" autoComplete="email" maxLength={254}
            value={form.email} error={errors.email}
            hint={agenda.confirmation === "EMAIL_CONFIRM" ? "Enviaremos um link para você confirmar o agendamento." : "Enviaremos as instruções do agendamento."}
            onChange={(v) => onChange({ email: v })}
          />
        )}
        {phone && (
          <TextField
            id="donor-phone" label="Telefone" required={phone === "REQUIRED"} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={15}
            value={form.phone} error={errors.phone} onChange={(v) => onChange({ phone: maskPhone(v) })}
          />
        )}
        {cpf && (
          <TextField
            id="donor-cpf" label="CPF" required={cpf === "REQUIRED"} inputMode="numeric" maxLength={14}
            value={form.cpf} error={errors.cpf} onChange={(v) => onChange({ cpf: maskCPF(v) })}
          />
        )}
        {birth && (
          <TextField
            id="donor-birth" label="Data de nascimento" required={birth === "REQUIRED"} type="date" autoComplete="bday"
            max={todayInTz(agenda.timezone)} value={form.birthDate} error={errors.birthDate}
            hint={agenda.minAge !== null || agenda.maxAge !== null
              ? `Esta agenda atende ${agenda.minAge !== null && agenda.maxAge !== null ? `de ${agenda.minAge} a ${agenda.maxAge} anos` : agenda.minAge !== null ? `a partir de ${agenda.minAge} anos` : `até ${agenda.maxAge} anos`}.`
              : undefined}
            onChange={(v) => onChange({ birthDate: v })}
          />
        )}
        <AptidaoTempoAviso result={aptidao} />
      </section>

      {agenda.campaignQuestions && (
        <CampaignQuestionsSection
          questions={agenda.campaignQuestions} value={form.campaign} errors={errors}
          onChange={(campaign) => onChange({ campaign })}
        />
      )}

      {agenda.questionario && agenda.questionario.perguntas.length > 0 && (
        <section aria-labelledby="form-q-title" className={`${cardCls} p-4 sm:p-5 space-y-4`}>
          <h2 id="form-q-title" className="text-sm font-black uppercase tracking-wider text-slate-700">
            {agenda.questionario.title || "Triagem"}
          </h2>
          {agenda.questionario.perguntas.map((q) => (
            <Question
              key={q.key} q={q} value={form.answers[q.key]} error={errors[questionErrorKey(q.key)]}
              onChange={(v) => onChange({ answers: { ...form.answers, [q.key]: v } })}
            />
          ))}
        </section>
      )}

      <section aria-labelledby="form-consent-title" className={`${cardCls} p-4 sm:p-5 space-y-5`}>
        <h2 id="form-consent-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Privacidade e consentimento</h2>
        <ConsentCheck
          id="consent-privacy" checked={form.consent} error={errors.consent} onChange={(v) => onChange({ consent: v })}
          title="Aviso de privacidade" text={agenda.privacyNotice}
          label={`Li e aceito o aviso de privacidade${agenda.consentVersion ? ` (versão ${agenda.consentVersion})` : ""}.`}
        />
        {agenda.requiresHealthConsent && (
          <ConsentCheck
            id="consent-health" checked={form.healthConsent} error={errors.healthConsent} onChange={(v) => onChange({ healthConsent: v })}
            title="Dados de saúde" text={agenda.healthConsentText}
            label="Autorizo o uso das minhas respostas de triagem (dados de saúde) para avaliar a minha elegibilidade."
          />
        )}
        {guardian && (
          <ConsentCheck
            id="consent-guardian" checked={form.guardianConsent} error={errors.guardianConsent} onChange={(v) => onChange({ guardianConsent: v })}
            title="Autorização do responsável" text={agenda.guardianConsentText}
            label="Declaro ser o responsável legal e autorizo este agendamento de menor de 18 anos."
          />
        )}
        {agenda.donorProfileEnabled && page.rules.saveData && (
          <div className="space-y-1 border-t border-slate-200 pt-4">
            <p className="text-sm font-black text-slate-700">{PROFILE_TEXT.title}</p>
            <label htmlFor="save-profile" className="flex items-start gap-3 min-h-[44px] cursor-pointer text-sm text-slate-800">
              <Checkbox
                id="save-profile"
                checked={form.saveProfile}
                onCheckedChange={(v) => onChange({ saveProfile: v === true })}
                aria-describedby="save-profile-hint save-profile-status"
                className="mt-0.5 size-5 border-slate-400"
              />
              <span>{PROFILE_TEXT.label} <span className="font-normal text-slate-600">(opcional)</span></span>
            </label>
            <p id="save-profile-hint" className="text-xs leading-relaxed text-slate-600">{PROFILE_TEXT.body}</p>
            <p id="save-profile-status" aria-live="polite" className={`text-xs font-bold ${profileNote ? "text-amber-900" : ""}`}>
              {profileNote}
            </p>
          </div>
        )}
      </section>

      {/* Honeypot: invisível a pessoas e leitores de tela, fora da ordem de tabulação. Robôs costumam preenchê-lo. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="donor-contact-ref">Não preencha este campo</label>
        <input
          id="donor-contact-ref" name="contact_ref" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true"
          value={form.contact_ref} onChange={(e) => onChange({ contact_ref: e.target.value })}
        />
      </div>

      {agenda.requiresCaptcha && (
        <section aria-labelledby="form-captcha-title" className={`${cardCls} p-4 sm:p-5 space-y-3`}>
          <h2 id="form-captcha-title" className="text-sm font-black uppercase tracking-wider text-slate-700">Verificação de segurança</h2>
          {captcha}
          {errors.captcha && !captcha && <p role="alert" className="text-red-700 text-xs font-bold">{errors.captcha}</p>}
        </section>
      )}
    </div>
  );
};
