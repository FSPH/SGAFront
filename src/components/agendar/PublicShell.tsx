import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ShieldCheck } from "lucide-react";
import sgaLogo from "@/asssets/logos/logo-sga.png";
import { cn } from "@/lib/utils";
import { Link } from "react-router";
import { PublicPageProvider, usePublicPage } from "./PublicPageContext";
import { ancestorHost, embedAllowed, isFramed, postToHost, storedParams } from "./embedMode";

interface PublicShellProps {
  /** Sem `title`, usa o título da página configurada (primeira tela). */
  title?: string;
  subtitle?: string;
  /** Texto vigente do aviso de privacidade (páginas de uma agenda): o rodapé o abre numa janela. */
  privacyNotice?: string | null;
  children: React.ReactNode;
}

/** Variáveis CSS que o agendamento incorporado herda (cor, cantos); fora dele valem os padrões do SGA. */
export const embedStyle = (color: string, corners: "retos" | "suaves" | "arredondados"): React.CSSProperties => ({
  ["--pub-color" as string]: color,
  ["--pub-radius" as string]: { retos: "4px", suaves: "10px", arredondados: "999px" }[corners],
  ["--pub-card-radius" as string]: { retos: "4px", suaves: "12px", arredondados: "18px" }[corners],
});

const footerLink = "inline-flex min-h-6 items-center font-semibold text-slate-700 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";

function Inner({ title, subtitle, privacyNotice, children }: PublicShellProps) {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const { page, loaded } = usePublicPage();
  // Dentro de um iframe (agendamento incorporado): visual compacto, parâmetros do código gerado e só em site autorizado.
  const framed = isFramed();
  const params = framed ? storedParams() : null;
  const embedded = params ? { header: params.header } : undefined;
  const allowed = !framed || (loaded && embedAllowed(ancestorHost(), page.embed.domains));
  const heading = title ?? page.title;
  const lead = title ? subtitle : page.subtitle;
  const brand = page.headerName || "Agendamento online";
  useEffect(() => {
    if (embedded) return;
    const previous = document.title;
    document.title = `${heading} · ${brand}`;
    return () => { document.title = previous; };
  }, [heading, brand, embedded]);

  // Avisa a página que incorpora a altura do conteúdo (o iframe se ajusta sozinho).
  useEffect(() => {
    if (!framed || !allowed) return;
    const send = () => postToHost({ type: "sga:altura", height: Math.ceil(document.documentElement.scrollHeight) });
    send();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(send) : null;
    ro?.observe(document.body);
    return () => ro?.disconnect();
  }, [framed, allowed]);

  if (framed && !loaded) return <div role="status" className="p-6 text-sm text-slate-600">Carregando…</div>;
  if (!allowed) {
    return (
      <div role="alert" className="p-6 text-center text-sm font-semibold text-slate-700">
        Este site não está autorizado a exibir o agendamento. Procure a instituição para agendar pelo endereço oficial.
      </div>
    );
  }

  const showHeader = !embedded || embedded.header;
  const brandCss = params ? embedStyle(params.color, params.corners) : undefined;
  return (
    <div style={{ ...brandCss, ...(params?.siteFont && params.fontFamily ? { fontFamily: params.fontFamily } : {}) }} className={cn("flex min-h-screen flex-col bg-background text-foreground", embedded && "min-h-0 bg-white")}>
      {showHeader && (
        <header className="border-b border-border bg-white print:hidden">
          <div className={cn("mx-auto flex items-center gap-3 px-4 py-3.5 sm:px-6", embedded ? "max-w-none" : "max-w-[960px]")}>
            <img src={page.logoUrl ?? sgaLogo} alt="" className="size-9 object-contain" />
            <span className="flex min-w-0 flex-col"><strong className="truncate text-[15px]">{brand}</strong><span className="text-xs text-slate-600">Sistema de Gestão de Atendimento</span></span>
            {(!params || params.consult) && <Link to="/agendar/consultar" className="ml-auto inline-flex h-[38px] items-center rounded-full border border-input bg-white px-4 text-[13px] font-bold text-foreground hover:bg-muted">Consultar meu agendamento</Link>}
          </div>
        </header>
      )}
      <div className={cn("mx-auto flex w-full flex-1 flex-col gap-4 px-4 pb-8 pt-6 sm:px-6", embedded ? "max-w-none pt-4" : "max-w-[960px] sm:pt-7")}>
        <main className="flex flex-col gap-4.5 gap-y-[18px]">
          <div className="flex flex-col gap-1.5">
            <h1 className={cn("break-words font-extrabold tracking-[-0.01em]", embedded ? "text-xl" : "text-2xl sm:text-[30px]")}>{heading}</h1>
            {lead && <p className="text-[15px] text-slate-600">{lead}</p>}
          </div>
          {children}
        </main>
      </div>
      {!embedded && (
        <footer className="border-t border-[#E2E8F0] bg-white print:hidden">
          <div className="mx-auto flex max-w-[960px] flex-col gap-2 px-4 py-3.5 text-[12.5px] text-slate-600 sm:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-slate-700">{`© ${new Date().getFullYear()} ${brand}`}</span>
              <nav aria-label="Privacidade" className="flex flex-wrap gap-x-4 sm:ml-auto">
                {privacyNotice ? (
                  <button type="button" onClick={() => setPrivacyOpen(true)} className={footerLink}>Aviso de privacidade</button>
                ) : (
                  // Sem agenda aberta não há texto para mostrar: o aviso vigente fica na página de cada agenda.
                  <Link to="/agendar" className={footerLink} title="O aviso de privacidade aparece na página de cada agenda">Aviso de privacidade</Link>
                )}
                <Link to="/agendar/consultar?acao=apagar" className={footerLink}>Apagar meu cadastro</Link>
              </nav>
            </div>
            <p className="flex items-start gap-1.5 text-xs">
              <ShieldCheck className="mt-px size-3.5 shrink-0 text-primary" aria-hidden="true" />
              Seus dados são usados apenas para este agendamento, conforme a Lei Geral de Proteção de Dados (LGPD), e o aviso de privacidade completo é exibido antes de você confirmar.
            </p>
          </div>
        </footer>
      )}
      {privacyNotice && (
        <Dialog open={privacyOpen} onOpenChange={setPrivacyOpen}>
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Aviso de privacidade</DialogTitle>
              <DialogDescription className="sr-only">Texto vigente do aviso de privacidade</DialogDescription>
            </DialogHeader>
            <p className="whitespace-pre-line text-sm text-slate-700">{privacyNotice}</p>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/**
 * Casca das páginas públicas (`/#/agendar`): sem Navbar/sidebar e sem login. Cabeçalho, título e logo vêm da Página de agendamento
 * configurada; no modo `embedded` serve ao agendamento incorporado em outros sites.
 */
export const PublicShell: React.FC<PublicShellProps> = (props) => (
  <PublicPageProvider>
    <Inner {...props} />
  </PublicPageProvider>
);
