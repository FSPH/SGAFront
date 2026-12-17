import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Info, ExternalLink, KeyRound, Link2, Loader2, Mail, MessageCircle, RefreshCw, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlert } from "@/hooks/useAlert";
import { cn } from "@/lib/utils";
import { copyToClipboard } from "@/lib/clipboard";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignInvite } from "@/shared/captacaoConvite";
import { INVITE_COPY, describeInviteError, whatsappInviteUrl } from "./campanhaInvite";

interface Props {
  campaignId: number;
  campaignName: string;
}

type Feedback = { tone: "ok" | "error"; text: string } | null;

const btn = "h-9 rounded-[10px] px-4 font-bold";
const COPIED_MS = 2500;

/**
 * Cartão "Link de convite para o parceiro" (etapa Público, campanha FECHADA já gravada). O link vem do servidor a cada
 * leitura (o token é derivado, nunca guardado); aqui ele só vive em memória e não é logado. Janelas externas abrem com
 * `noopener,noreferrer`.
 */
export const CampanhaInviteCard: React.FC<Props> = ({ campaignId, campaignName }) => {
  const [invite, setInvite] = useState<CampaignInvite | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<"rotate" | "email" | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const timer = useRef<number | undefined>(undefined);
  const { confirm, alertModal } = useAlert();

  const load = useCallback(() => {
    setLoadError(null);
    setInvite(null);
    let cancelled = false;
    captacaoService.getCampaignInvite(campaignId)
      .then((d) => { if (!cancelled) setInvite(d); })
      .catch((e) => { if (!cancelled) setLoadError(describeInviteError(e, "load")); });
    return () => { cancelled = true; };
  }, [campaignId]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => load(), [load]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const wrap = "rounded-[12px] border border-[#BFDBFE] bg-[#F5F8FF] p-4 space-y-3";

  if (loadError) {
    return (
      <div role="alert" className={cn(wrap, "text-sm text-red-800")}>
        <p>{loadError}</p>
        <Button type="button" variant="outline" className={btn} onClick={() => { void load(); }}>Tentar novamente</Button>
      </div>
    );
  }
  if (!invite) {
    return <div className={wrap} aria-busy="true"><p role="status" className="text-sm text-slate-600">Carregando link de convite…</p></div>;
  }
  if (!invite.enabled) return null;

  const url = invite.url;
  const shown = short && invite.shortUrl ? invite.shortUrl : url;
  const actionsOff = !shown;

  const say = (tone: "ok" | "error", text: string) => setFeedback({ tone, text });

  const toggleShort = () => {
    const next = !short;
    setShort(next);
    setCopied(false);
    say("ok", next ? INVITE_COPY.shortened : INVITE_COPY.full);
  };

  const copy = async () => {
    if (!shown) return;
    const ok = await copyToClipboard(shown);
    if (ok) {
      setCopied(true);
      say("ok", INVITE_COPY.copied);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } else {
      setCopied(false);
      say("error", INVITE_COPY.copyFailed);
    }
  };

  const openExternal = (href: string) => { window.open(href, "_blank", "noopener,noreferrer"); };

  const sendEmail = async () => {
    setBusy("email");
    try {
      await captacaoService.sendCampaignInviteEmail(campaignId);
      say("ok", INVITE_COPY.emailSent);
    } catch (e) {
      say("error", describeInviteError(e, "email"));
    } finally {
      setBusy(null);
    }
  };

  const rotate = async () => {
    setBusy("rotate");
    try {
      setInvite(await captacaoService.rotateCampaignInvite(campaignId));
      setShort(false);
      setCopied(false);
      say("ok", INVITE_COPY.rotated);
    } catch (e) {
      say("error", describeInviteError(e, "rotate"));
    } finally {
      setBusy(null);
    }
  };

  const emailOff = actionsOff || !invite.partnerEmailAvailable || busy !== null;

  return (
    <section aria-labelledby={`invite-title-${campaignId}`} className={wrap}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`invite-title-${campaignId}`} className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Link2 className="w-4 h-4 text-blue-700" aria-hidden="true" /> Link de convite para o parceiro
        </h3>
        {invite.partnerName && (
          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-xs font-bold text-blue-800">
            <KeyRound className="w-3 h-3" aria-hidden="true" /> {invite.partnerName}
          </span>
        )}
      </div>
      <p className="text-sm text-slate-700">
        Envie este link ao parceiro para ele repassar ao público dele. Só quem abrir a página por este link consegue agendar. A campanha não aparece na página pública de agendamento.
      </p>

      {!url && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">{INVITE_COPY.noOrigin}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <p aria-label="Link de convite" title={shown ?? undefined} className="min-w-0 flex-1 basis-64 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700">
          {shown ?? "—"}
        </p>
        <Button type="button" variant="outline" className={btn} disabled={actionsOff || (!short && !invite.shortUrl)} onClick={toggleShort}>
          <Scissors aria-hidden="true" /> {short ? "Link completo" : "Encurtar link"}
        </Button>
        <Button type="button" variant="outline" className={cn(btn, copied && "border-emerald-300 bg-emerald-50 text-emerald-800")} disabled={actionsOff} onClick={() => void copy()}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Link copiado" : "Copiar link"}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className={btn} disabled={emailOff} aria-busy={busy === "email" || undefined}
          title={!invite.partnerEmailAvailable ? INVITE_COPY.noPartnerEmail : undefined} onClick={() => void sendEmail()}>
          {busy === "email" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Mail aria-hidden="true" />} Enviar por e-mail
        </Button>
        <Button type="button" variant="outline" className={btn} disabled={actionsOff} onClick={() => shown && openExternal(whatsappInviteUrl(campaignName, shown))}>
          <MessageCircle aria-hidden="true" /> Enviar por WhatsApp
        </Button>
        <Button type="button" variant="outline" className={btn} disabled={!url} onClick={() => url && openExternal(url)}>
          <ExternalLink aria-hidden="true" /> Abrir página da campanha
        </Button>
        <Button type="button" variant="outline" className={cn(btn, "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100")} disabled={busy !== null}
          aria-busy={busy === "rotate" || undefined}
          onClick={() => confirm("Gerar novo link?", INVITE_COPY.confirmRotate, () => void rotate(), "Gerar novo link")}>
          {busy === "rotate" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />} Gerar novo link
        </Button>
      </div>
      {!invite.partnerEmailAvailable && (
        <p className="text-xs text-slate-600">{INVITE_COPY.noPartnerEmail} Cadastre o e-mail no parceiro para habilitar o envio por e-mail.</p>
      )}

      <p role="status" aria-live="polite" className={cn("min-h-5 text-sm font-medium", feedback?.tone === "error" ? "text-red-700" : "text-emerald-800")}>
        {feedback?.text}
      </p>
      <p className="text-xs text-slate-600">
        O link só funciona com a campanha ativa e dentro da janela de inscrição. Gerar um novo link desativa o anterior.
      </p>
      {alertModal}
    </section>
  );
};

/** Aviso (sem link ainda) da etapa Público: assistente de criação e mudanças de público não salvas. */
export const InviteNote: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="note" className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
    <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" /> {children}
  </p>
);
