import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail, Trash2, AlertTriangle } from "lucide-react";
import { useAlert } from "@/hooks/useAlert";
import { maskCPF } from "@/lib/masks";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import { DONOR_CODE_LENGTH, DONOR_CODE_RE, isValidCpf, type DonorCodePurpose, type DonorProfile } from "@/shared/captacao";
import { TextField } from "./DonorForm";
import { TurnstileWidget } from "./TurnstileWidget";
import { turnstileSiteKey } from "./turnstileConfig";
import { EMAIL_RE, describeDonorCodeError } from "./agendarLogic";
import { cardCls, dangerBtn, primaryBtn, secondaryBtn } from "./styles";

/** Sempre a mesma frase, exista ou não o cadastro (o back responde igual; a tela não pode denunciar). */
export const UNIFORM_SENT_MESSAGE = "Se houver cadastro, enviamos um código para o e-mail informado. Ele vale por poucos minutos.";

interface DonorRecoveryProps {
  /** Ações oferecidas (a primeira é a mais comum). Na consulta do agendamento só `ERASE`. */
  purposes: readonly DonorCodePurpose[];
  /** Dados recuperados (PREFILL) + o par CPF/e-mail já validado, para o formulário preencher tudo. */
  onRecovered?: (donor: DonorProfile, identity: { cpf: string; email: string }) => void;
  title?: string;
  description?: string;
}

type Phase = "closed" | "request" | "code";

/**
 * Recuperar (PREFILL) ou apagar (ERASE) o cadastro de doador: CPF + e-mail + CAPTCHA -> código por e-mail -> ação.
 * Vive DENTRO do <form> de agendamento na etapa de dados, então os botões são `type="button"` e o Enter nos campos
 * é interceptado: nunca pode enviar o agendamento. CPF, e-mail e código ficam só em memória e são limpos ao concluir.
 */
export const DonorRecovery: React.FC<DonorRecoveryProps> = ({
  purposes, onRecovered, title = "Já agendou antes? Recupere seus dados",
  description = "Informe o CPF e o e-mail do cadastro. Enviaremos um código para esse e-mail e, com ele, preenchemos o formulário para você.",
}) => {
  const { confirm, alertModal } = useAlert();
  const [phase, setPhase] = useState<Phase>("closed");
  const [purpose, setPurpose] = useState<DonorCodePurpose>(purposes[0] ?? "PREFILL");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const lock = useRef(false);

  const siteKey = turnstileSiteKey();
  // Sem site key (dev) o widget não existe: o back decide se aceita o POST sem token.
  const captchaOk = !siteKey || Boolean(captchaToken);
  const erasing = purpose === "ERASE";
  const headingId = "recover-title";

  useEffect(() => {
    if (phase === "code") document.getElementById("recover-code")?.focus();
  }, [phase]);

  const wipe = () => { setCpf(""); setEmail(""); setCode(""); setFieldErrors({}); setCaptchaToken(null); };
  const open = (p: DonorCodePurpose) => { setPurpose(p); setPhase("request"); setError(null); setNotice(null); };
  const close = () => { wipe(); setPhase("closed"); setError(null); };

  const requestCode = async () => {
    if (lock.current) return;
    const found: Record<string, string> = {};
    if (!isValidCpf(cpf)) found.cpf = "CPF inválido";
    if (!EMAIL_RE.test(email.trim()) || email.trim().length > 254) found.email = "E-mail inválido";
    setFieldErrors(found);
    setError(null);
    if (Object.keys(found).length > 0) return;
    if (!captchaOk) { setError("Confirme que você não é um robô."); return; }
    lock.current = true;
    setBusy(true);
    try {
      await captacaoPublicService.requestCode({
        cpf: cpf.replace(/\D/g, ""), email: email.trim(), purpose, ...(captchaToken ? { captchaToken } : {}),
      });
      setCode("");
      setPhase("code");
    } catch (e) {
      setError(describeDonorCodeError(e, "Não foi possível enviar o código agora. Tente novamente."));
    } finally {
      // Token do Turnstile vale uma única verificação: novo desafio a cada tentativa.
      setCaptchaToken(null);
      setCaptchaReset((n) => n + 1);
      lock.current = false;
      setBusy(false);
    }
  };

  const submitCode = async () => {
    if (lock.current) return;
    if (!DONOR_CODE_RE.test(code)) { setFieldErrors({ code: `Informe os ${DONOR_CODE_LENGTH} dígitos do código` }); return; }
    setFieldErrors({});
    setError(null);
    lock.current = true;
    setBusy(true);
    const input = { cpf: cpf.replace(/\D/g, ""), email: email.trim(), code };
    try {
      if (erasing) {
        await captacaoPublicService.eraseProfile(input);
        setNotice("Seu cadastro foi apagado. Os agendamentos já feitos não são alterados.");
      } else {
        const donor = await captacaoPublicService.verifyCode(input);
        onRecovered?.(donor, { cpf: input.cpf, email: input.email });
        setNotice("Pronto! Preenchemos o formulário com os seus dados. Confira e corrija o que for preciso.");
      }
      wipe();
      setPhase("closed");
    } catch (e) {
      setCode("");
      setError(describeDonorCodeError(e, erasing ? "Não foi possível apagar o cadastro agora. Tente novamente." : "Não foi possível validar o código agora. Tente novamente."));
      document.getElementById("recover-code")?.focus();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const primaryAction = () => {
    if (phase === "request") return void requestCode();
    if (phase !== "code") return;
    if (erasing) {
      if (!DONOR_CODE_RE.test(code)) { setFieldErrors({ code: `Informe os ${DONOR_CODE_LENGTH} dígitos do código` }); return; }
      confirm(
        "Apagar meu cadastro?",
        "Seus dados guardados para agilizar agendamentos serão apagados. Esta ação é definitiva; você poderá criar um novo cadastro em um próximo agendamento.",
        () => void submitCode(),
        "Sim, apagar meu cadastro",
        "Voltar",
      );
      return;
    }
    void submitCode();
  };

  // Enter nos campos desta área nunca envia o agendamento (o <form> pai); só avança a ação daqui.
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      e.stopPropagation();
      if (!busy) primaryAction();
    }
  };

  return (
    <section aria-labelledby={headingId} className={`${cardCls} p-4 sm:p-5 space-y-4`} onKeyDown={onKeyDown}>
      <div className="flex items-start gap-3">
        <KeyRound className="w-5 h-5 mt-0.5 text-emerald-700 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id={headingId} className="text-sm font-black uppercase tracking-wider text-slate-700">
            {phase === "closed" || !erasing ? title : "Apagar meu cadastro"}
          </h2>
          {phase === "closed" && <p className="text-sm text-slate-700 mt-1">{description}</p>}
        </div>
      </div>

      {notice && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{notice}
        </p>
      )}

      {phase === "closed" && (
        <div className="flex flex-col sm:flex-row gap-3">
          {purposes.includes("PREFILL") && (
            <button type="button" className={secondaryBtn} onClick={() => open("PREFILL")}>
              <Mail className="w-4 h-4" aria-hidden="true" /> Recuperar meus dados
            </button>
          )}
          {purposes.includes("ERASE") && (
            <button type="button" className={dangerBtn} onClick={() => open("ERASE")}>
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Apagar meu cadastro
            </button>
          )}
        </div>
      )}

      {phase === "request" && (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            {erasing
              ? "Informe o CPF e o e-mail do cadastro. Enviaremos um código para esse e-mail para confirmar o pedido."
              : description}
          </p>
          <TextField
            id="recover-cpf" label="CPF" required inputMode="numeric" maxLength={14} autoComplete="off"
            value={cpf} error={fieldErrors.cpf} onChange={(v) => { setCpf(maskCPF(v)); setFieldErrors((p) => ({ ...p, cpf: "" })); }}
          />
          <TextField
            id="recover-email" label="E-mail" required type="email" inputMode="email" maxLength={254} autoComplete="off"
            value={email} error={fieldErrors.email} onChange={(v) => { setEmail(v); setFieldErrors((p) => ({ ...p, email: "" })); }}
          />
          <TurnstileWidget
            onToken={(t) => { setCaptchaToken(t); if (t) setError(null); }}
            resetSignal={captchaReset}
          />
          {error && <ErrorLine message={error} />}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
            <button type="button" className={secondaryBtn} onClick={close} disabled={busy}>Cancelar</button>
            <button type="button" className={primaryBtn} onClick={primaryAction} disabled={busy} aria-busy={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Mail className="w-4 h-4" aria-hidden="true" />}
              {busy ? "Enviando…" : "Enviar código"}
            </button>
          </div>
        </div>
      )}

      {phase === "code" && (
        <div className="space-y-4">
          <p role="status" aria-live="polite" className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
            <Mail className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{UNIFORM_SENT_MESSAGE}
          </p>
          <TextField
            id="recover-code" label="Código de 6 dígitos" required inputMode="numeric" maxLength={DONOR_CODE_LENGTH} autoComplete="one-time-code"
            value={code} error={fieldErrors.code}
            onChange={(v) => { setCode(v.replace(/\D/g, "").slice(0, DONOR_CODE_LENGTH)); setFieldErrors({}); }}
          />
          {error && <ErrorLine message={error} />}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
            <button type="button" className={secondaryBtn} onClick={() => { setPhase("request"); setError(null); setCode(""); }} disabled={busy}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Não recebi / alterar dados
            </button>
            <button type="button" className={erasing ? dangerBtn : primaryBtn} onClick={primaryAction} disabled={busy} aria-busy={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : erasing ? <Trash2 className="w-4 h-4" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              {erasing ? "Apagar meu cadastro" : "Validar código"}
            </button>
          </div>
        </div>
      )}
      {alertModal}
    </section>
  );
};

const ErrorLine: React.FC<{ message: string }> = ({ message }) => (
  <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-800">
    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{message}
  </p>
);
