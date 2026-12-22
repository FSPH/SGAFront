import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarX2, Check, Info, Loader2, Megaphone, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/apiClient";
import { formatDateISO } from "@/lib/format";
import { maskCPF } from "@/lib/masks";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import type { ConvocacaoPrefill, DonorProfile, PublicAgenda, PublicAvailability, PublicBookingResponse, PublicSlot } from "@/shared/captacao";
import { Comprovante } from "./Comprovante";
import { DonorForm } from "./DonorForm";
import { DonorRecovery } from "./DonorRecovery";
import { usePublicPage } from "./PublicPageContext";
import { postToHost } from "./embedMode";
import { SlotPicker } from "./SlotPicker";
import { TurnstileWidget } from "./TurnstileWidget";
import { turnstileSiteKey } from "./turnstileConfig";
import {
  buildBookingInput, dayWindow, describeBookingError, describeReadError, donorPrefillPatch, donorRecoveryAvailable, emptyForm, formatSlotLong, hasNextWindow, isCampaignErrorKey, todayInTz,
  validateForm, type FormErrors, type FormState,
} from "./agendarLogic";
import { cardCls, primaryBtn, secondaryBtn } from "./styles";

const STEPS = [
  { id: "horario", label: "Data e horário" },
  { id: "dados", label: "Seus dados" },
  { id: "comprovante", label: "Conclusão" },
] as const;

interface AgendarFluxoProps {
  slug: string;
  /**
   * Token do convite de uma campanha FECHADA: vai em `?c=` na agenda e na disponibilidade e em `inviteToken` no POST.
   * Nunca é exibido, logado nem guardado (só props/closures em memória).
   */
  inviteToken?: string;
  /**
   * Token do link da convocação por WhatsApp (`cv`): pré-preenche nome/telefone/nascimento (editáveis) e vai em `convocacaoToken` no
   * POST. Link inválido/expirado não mostra erro: o formulário só segue vazio. Mesmo cuidado do convite: só em memória.
   */
  convocacaoToken?: string;
  /** Notifica o título (nome da agenda) para o cabeçalho da página. */
  onAgendaLoaded?: (agenda: PublicAgenda) => void;
}

/** Fluxo do doador: data/horário -> dados + consentimentos (+ CAPTCHA) -> comprovante. Nada é guardado em storage. */
export const AgendarFluxo: React.FC<AgendarFluxoProps> = ({ slug, inviteToken, convocacaoToken, onAgendaLoaded }) => {
  const { page: pageConfig } = usePublicPage();
  const [agenda, setAgenda] = useState<PublicAgenda | null>(null);
  const [agendaState, setAgendaState] = useState<"loading" | "ready" | "notfound" | "error">("loading");
  const [agendaError, setAgendaError] = useState<string | null>(null);

  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);

  // Disponibilidade
  const [page, setPage] = useState(0);
  const [availability, setAvailability] = useState<PublicAvailability | null>(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [availVersion, setAvailVersion] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);

  // Formulário
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [result, setResult] = useState<PublicBookingResponse | null>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const submitLock = useRef(false);
  const [convocacaoPrefill, setConvocacaoPrefill] = useState<ConvocacaoPrefill["prefill"] | null>(null);
  const prefillAplicado = useRef(false);

  const loadAgenda = useCallback(async (silent = false) => {
    if (!silent) setAgendaState("loading");
    try {
      const a = await captacaoPublicService.getAgenda(slug, inviteToken);
      setAgenda(a);
      setAgendaState("ready");
      onAgendaLoaded?.(a);
      return a;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setAgendaState("notfound");
      else {
        setAgendaError(describeReadError(e, "Não foi possível carregar a agenda."));
        setAgendaState("error");
      }
      return null;
    }
  }, [slug, inviteToken, onAgendaLoaded]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void loadAgenda(); }, [loadAgenda]);

  const window31 = useMemo(
    () => (agenda ? dayWindow(todayInTz(agenda.timezone), agenda.maxAdvanceDays, page) : null),
    [agenda, page],
  );

  useEffect(() => {
    if (!agenda || !window31) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvailLoading(true);
    setAvailError(null);
    captacaoPublicService.getAvailability(agenda.slug, window31.from, window31.to, inviteToken)
      .then((a) => { if (!cancelled) setAvailability(a); })
      .catch((e) => { if (!cancelled) setAvailError(describeReadError(e, "Não foi possível carregar os horários.")); })
      .finally(() => { if (!cancelled) setAvailLoading(false); });
    return () => { cancelled = true; };
    // `agenda.slug` identifica a agenda; recarregar o texto de consentimento não deve refazer a consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agenda?.slug, window31?.from, window31?.to, availVersion]);

  const slotDate = selectedDate ?? "";
  const captchaRequired = Boolean(agenda?.requiresCaptcha);
  const siteKey = turnstileSiteKey();
  // Sem site key (dev) o widget não existe: o back decide se aceita o POST sem token.
  const captchaOk = !captchaRequired || !siteKey || Boolean(captchaToken);

  const patchForm = useCallback((patch: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(patch)) {
        delete next[k];
        if (k === "answers") for (const key of Object.keys(next)) if (key.startsWith("q:")) delete next[key];
        if (k === "campaign") for (const key of Object.keys(next)) if (isCampaignErrorKey(key)) delete next[key];
      }
      return next;
    });
  }, []);

  /** Preenche o formulário com o cadastro recuperado (tudo continua editável); só campos que a agenda pede. */
  const applyRecovered = useCallback((donor: DonorProfile, identity: { cpf: string; email: string }) => {
    if (!agenda) return;
    patchForm({ ...donorPrefillPatch(agenda, donor), cpf: maskCPF(identity.cpf), email: identity.email });
  }, [agenda, patchForm]);

  // Link da convocação (`cv`): busca o prefill uma vez. 404 LINK_INVALIDO (ou qualquer falha) => formulário vazio, sem aviso.
  useEffect(() => {
    if (!convocacaoToken) return;
    let cancelled = false;
    captacaoPublicService.getConvocacaoPrefill(convocacaoToken)
      .then((r) => { if (!cancelled) setConvocacaoPrefill(r.prefill); })
      .catch(() => { /* link inválido/expirado não é falha para o doador: segue sem prefill */ });
    return () => { cancelled = true; };
  }, [convocacaoToken]);

  // Aplica o prefill quando a agenda chega (precisa dos campos dela), uma vez e só nos campos ainda vazios (não apaga o que o doador digitou).
  useEffect(() => {
    if (!agenda || !convocacaoPrefill || prefillAplicado.current) return;
    prefillAplicado.current = true;
    const patch = donorPrefillPatch(agenda, convocacaoPrefill);
    setForm((f) => {
      const vazios = Object.fromEntries(Object.entries(patch).filter(([k]) => !f[k as keyof typeof patch]));
      return { ...f, ...vazios };
    });
  }, [agenda, convocacaoPrefill]);

  const refreshCaptcha = () => { setCaptchaToken(null); setCaptchaReset((n) => n + 1); };

  const showBanner = (msg: string) => {
    setBanner(msg);
    window.setTimeout(() => bannerRef.current?.focus(), 0);
  };

  const goToStep = (n: number) => {
    setStep(n);
    setBanner(null);
    window.scrollTo?.({ top: 0 });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agenda || !selectedSlot || submitLock.current) return;
    const found = validateForm(agenda, form, slotDate, captchaOk);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      showBanner("Confira os campos destacados e tente novamente.");
      const first = Object.keys(found)[0];
      window.setTimeout(() => {
        const id = first === "name" ? "donor-name" : first === "consent" ? "consent-privacy" : first.startsWith("q:") ? `q-${first.slice(2)}` : isCampaignErrorKey(first) ? first : first === "email" ? "donor-email" : first === "phone" ? "donor-phone" : first === "cpf" ? "donor-cpf" : first === "birthDate" ? "donor-birth" : first === "healthConsent" ? "consent-health" : first === "guardianConsent" ? "consent-guardian" : "";
        if (id) document.getElementById(id)?.focus();
      }, 0);
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setBanner(null);
    try {
      const input = buildBookingInput(agenda, form, selectedSlot.start, slotDate, captchaToken);
      if (convocacaoToken) input.convocacaoToken = convocacaoToken;
      const res = await captacaoPublicService.book(agenda.slug, input, inviteToken);
      // Dado pessoal sai da memória do formulário; só o comprovante (e o manageToken, uma vez) permanece no estado.
      setForm(emptyForm());
      setResult(res);
      // Incorporado em outro site: avisa que concluiu (só agenda e data; nenhum dado pessoal), se a página permitir.
      if (pageConfig.embed.events) postToHost({ type: "sga:agendamento-concluido", servico: "", agenda: agenda.name, data: slotDate });
      setMaxReached(2);
      goToStep(2);
    } catch (err) {
      const info = describeBookingError(err);
      if (requiresFreshCaptcha()) refreshCaptcha();
      switch (info.kind) {
        case "consent":
          setForm((f) => ({ ...f, consent: false, healthConsent: false, guardianConsent: false }));
          await loadAgenda(true);
          showBanner(info.message);
          break;
        case "agenda_changed":
          await loadAgenda(true);
          showBanner(info.message);
          break;
        case "slot":
          setSelectedSlot(null);
          setAvailVersion((n) => n + 1);
          goToStep(0);
          showBanner(info.message);
          break;
        case "validation":
          setErrors(info.fields);
          showBanner(info.message);
          break;
        default:
          showBanner(info.message);
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  function requiresFreshCaptcha() { return captchaRequired && Boolean(siteKey); }

  // ─── Estados da agenda ────────────────────────────────────────────────────

  if (agendaState === "loading") {
    return (
      <div aria-busy="true" className="space-y-3">
        <span className="sr-only" role="status">Carregando agenda…</span>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (agendaState === "notfound") {
    return (
      <div className={`${cardCls} p-8 text-center space-y-3`}>
        <CalendarX2 className="w-10 h-10 mx-auto text-slate-500" aria-hidden="true" />
        <h2 className="text-lg font-black text-slate-800">Agenda não encontrada</h2>
        <p className="text-sm text-slate-600">Esta agenda não existe ou não está aberta para agendamentos.</p>
        <Link to="/agendar" className={primaryBtn}>Ver agendas disponíveis</Link>
      </div>
    );
  }
  if (agendaState === "error" || !agenda) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 space-y-3">
        <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />{agendaError ?? "Não foi possível carregar a agenda."}</p>
        <button type="button" className={secondaryBtn} onClick={() => void loadAgenda()}>Tentar novamente</button>
      </div>
    );
  }

  const done = step === 2;
  return (
    <div className="space-y-5">
      <nav aria-label="Etapas do agendamento">
        <p className="sr-only" aria-live="polite">Etapa {step + 1} de {STEPS.length}: {STEPS[step]?.label}</p>
        <ol className="grid grid-cols-3 gap-2" aria-label="Progresso do agendamento">
          {STEPS.map((s, i) => {
            const stepDone = i < step;
            const isCurrent = i === step;
            // Concluído: não dá para voltar e reenviar o mesmo formulário.
            const reachable = !done && !isCurrent && i <= maxReached;
            const cls = `flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border-2 bg-white px-3 py-2.5 text-left text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              isCurrent ? "border-blue-600 text-blue-700" : stepDone ? "border-green-200 text-green-800" : "border-slate-200 text-slate-500"
            }`;
            const content = (
              <>
                <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-black text-white ${isCurrent ? "bg-blue-600" : stepDone ? "bg-green-600" : "bg-slate-500"}`}>
                  {stepDone ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0 break-words leading-tight">{s.label}</span>
                {stepDone && <span className="sr-only"> (concluída)</span>}
              </>
            );
            return (
              <li key={s.id} aria-current={isCurrent ? "step" : undefined}>
                {reachable
                  ? <button type="button" className={`${cls} hover:bg-green-50`} onClick={() => goToStep(i)}>{content}</button>
                  : <span className={cls}>{content}</span>}
              </li>
            );
          })}
        </ol>
      </nav>

      {banner && (
        <div ref={bannerRef} tabIndex={-1} role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-800 outline-none">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> <p>{banner}</p>
        </div>
      )}

      {step === 0 && (
        <>
          {agenda.campaign && (
            <section aria-label="Campanha" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
              <Megaphone className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-black">{agenda.campaign.name}</p>
                <p className="text-xs font-bold">Campanha de {formatDateISO(agenda.campaign.startsOn)} a {formatDateISO(agenda.campaign.endsOn)}</p>
                {agenda.campaign.publicText && <p className="whitespace-pre-line">{agenda.campaign.publicText}</p>}
              </div>
            </section>
          )}
          {agenda.instructions && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
              <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p className="whitespace-pre-line">{agenda.instructions}</p>
            </div>
          )}
          <SlotPicker
            availability={availability}
            range={window31}
            loading={availLoading || (!availability && !availError)}
            error={availError}
            onRetry={() => setAvailVersion((n) => n + 1)}
            selectedDate={selectedDate}
            selectedSlot={selectedSlot}
            onSelectDate={(d) => { setSelectedDate(d); setSelectedSlot(null); }}
            onSelectSlot={setSelectedSlot}
            canPrev={page > 0}
            canNext={hasNextWindow(agenda.maxAdvanceDays, page)}
            onPrev={() => { setPage((p) => Math.max(0, p - 1)); setSelectedDate(null); setSelectedSlot(null); }}
            onNext={() => { setPage((p) => p + 1); setSelectedDate(null); setSelectedSlot(null); }}
          />
          <div className="flex justify-end">
            <button
              type="button"
              className={primaryBtn}
              disabled={!selectedSlot}
              onClick={() => { setMaxReached((m) => Math.max(m, 1)); goToStep(1); }}
            >
              Continuar <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {step === 1 && selectedSlot && (
        <form onSubmit={submit} noValidate className="space-y-5 relative">
          <div className={`${cardCls} p-4 flex items-center justify-between gap-3`}>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wider text-slate-600">Horário escolhido</p>
              <p className="text-sm font-bold text-slate-800 first-letter:uppercase">{formatSlotLong(selectedSlot.start, agenda.timezone)}</p>
            </div>
            <button type="button" className={secondaryBtn} onClick={() => goToStep(0)}>Alterar</button>
          </div>

          {donorRecoveryAvailable(agenda) && pageConfig.rules.recover && (
            <DonorRecovery purposes={["PREFILL", "ERASE"]} onRecovered={applyRecovered} />
          )}

          <DonorForm
            agenda={agenda}
            form={form}
            errors={errors}
            slotDate={slotDate}
            onChange={patchForm}
            captcha={
              <TurnstileWidget
                onToken={(t) => { setCaptchaToken(t); if (t) setErrors((p) => { const n = { ...p }; delete n.captcha; return n; }); }}
                resetSignal={captchaReset}
                error={errors.captcha}
              />
            }
          />

          <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3">
            <button type="button" className={secondaryBtn} onClick={() => goToStep(0)} disabled={submitting}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Voltar
            </button>
            <button type="submit" className={primaryBtn} disabled={submitting} aria-busy={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
              {submitting ? "Enviando…" : "Confirmar agendamento"}
            </button>
          </div>
        </form>
      )}

      {step === 2 && result && <Comprovante response={result} />}
    </div>
  );
};
