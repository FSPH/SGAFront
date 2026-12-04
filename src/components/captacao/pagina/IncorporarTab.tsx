import React, { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inputCls, selectCls } from "@/components/admin/crud/fieldClasses";
import { Segmented } from "@/components/admin/crud/fields";
import { cn } from "@/lib/utils";
import type { Agenda } from "@/shared/captacao";
import type { BookingPageInput } from "@/shared/captacaoPagina";
import type { Service } from "@/shared/types";
import { addDomain, buildEmbedCode, embedMailto, embedNote, isHex, type EmbedFormat, type EmbedOptions } from "./embedCode";

interface Props {
  draft: BookingPageInput;
  patch: (p: Partial<BookingPageInput>) => void;
  embed: EmbedOptions;
  setEmbed: (p: Partial<EmbedOptions>) => void;
  services: Service[];
  agendas: Agenda[];
  origin: string;
}

const COLORS: [string, string][] = [["#2563EB", "Azul"], ["#0F766E", "Verde-azulado"], ["#15803D", "Verde"], ["#7C3AED", "Roxo"], ["#B91C1C", "Vermelho"], ["#0F172A", "Grafite"]];
const FORMATS: { value: EmbedFormat; name: string; desc: string }[] = [
  { value: "quadro", name: "Quadro na página", desc: "Fica dentro de uma página do site, no lugar onde o código for colado." },
  { value: "flutuante", name: "Botão flutuante", desc: "Um botão fixo no canto da tela abre o agendamento por cima do site." },
  { value: "botao", name: "Botão do próprio site", desc: "Um botão ou link que o site já tem abre o agendamento numa janela." },
];
const track = (on: boolean) => cn("flex h-6 w-10 flex-none items-center rounded-full p-[3px]", on ? "justify-end bg-primary" : "justify-start bg-slate-300");
const Title: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{n}. {children}</span>;
const Switch: React.FC<{ name: string; desc: string; on: boolean; onChange: (v: boolean) => void }> = ({ name, desc, on, onChange }) => (
  <div className="flex items-center gap-3 border-t border-slate-100 py-2.5">
    <span className="flex flex-1 flex-col gap-0.5"><strong className="text-[13px]">{name}</strong><span className="text-xs text-slate-600">{desc}</span></span>
    <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={() => onChange(!on)} className={track(on)}><span className="block size-[18px] rounded-full bg-white" /></button>
  </div>
);
const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => <div className="flex flex-wrap items-center gap-3"><span className="w-[120px] text-[13px] font-bold">{label}</span>{children}</div>;

/** Aba "Incorporar": gera o código (script ou iframe) para colocar o agendamento em outro site, com sites autorizados. */
export const IncorporarTab: React.FC<Props> = ({ draft, patch, embed, setEmbed, services, agendas, origin }) => {
  const [domain, setDomain] = useState("");
  const [domainError, setDomainError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const code = buildEmbedCode(embed, origin);
  const note = embedNote(embed);
  const colorOk = isHex(embed.color);

  const add = () => {
    const r = addDomain(draft.embedDomains, domain);
    if (r.ok === false) { setDomainError(r.error); return; }
    patch({ embedDomains: r.list });
    setDomain("");
    setDomainError(null);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); } catch { /* sem permissão: o código continua visível */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="flex flex-col gap-4 rounded-[14px] border border-border bg-card p-5">
      <div className="flex flex-col gap-0.5"><h2 className="text-base font-extrabold">Incorporar em outro site</h2>
        <span className="text-[13px] leading-snug text-slate-600">Gere um código para colocar o agendamento no portal institucional ou em outro sistema. Ele usa as mesmas agendas, regras e textos desta página, numa versão compacta com todas as etapas e a consulta.</span></div>

      <div className="flex flex-col gap-2"><Title n={1}>Formato</Title>
        <div role="radiogroup" aria-label="Formato" className="grid gap-2 md:grid-cols-3">
          {FORMATS.map((f) => (
            <button key={f.value} type="button" role="radio" aria-checked={embed.format === f.value} onClick={() => setEmbed({ format: f.value, kind: f.value === "quadro" ? embed.kind : "script" })}
              className={cn("flex flex-col items-start gap-1 rounded-xl px-3.5 py-3 text-left", embed.format === f.value ? "border-2 border-primary bg-[#F5F8FF]" : "border border-input bg-white")}>
              <strong className="text-[13.5px]">{f.name}</strong><span className="text-xs leading-snug text-slate-600">{f.desc}</span>
            </button>
          ))}
        </div>
        {embed.format !== "quadro" && (embed.format === "flutuante" ? (
          <div className="grid gap-2.5 md:grid-cols-[1fr_220px]">
            <label className="flex flex-col gap-1 text-[12.5px] font-bold text-slate-700">Texto do botão<Input value={embed.buttonText} maxLength={40} onChange={(e) => setEmbed({ buttonText: e.target.value })} className={inputCls} /></label>
            <label className="flex flex-col gap-1 text-[12.5px] font-bold text-slate-700">Posição<select value={embed.position} onChange={(e) => setEmbed({ position: e.target.value as "direita" | "esquerda" })} className={selectCls}><option value="direita">Canto inferior direito</option><option value="esquerda">Canto inferior esquerdo</option></select></label>
          </div>
        ) : (
          <label className="flex flex-col gap-1 text-[12.5px] font-bold text-slate-700">Texto do botão de exemplo<Input value={embed.buttonText} maxLength={40} onChange={(e) => setEmbed({ buttonText: e.target.value })} className={inputCls} />
            <span className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-600">Qualquer botão ou link do site com o atributo <code>data-sga-agendar</code> passa a abrir o agendamento. O código abaixo já traz um exemplo.</span></label>
        ))}
      </div>

      <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5"><Title n={2}>Aparência</Title>
        <Row label="Cor principal">
          <div role="radiogroup" aria-label="Cor principal" className="flex gap-1.5">
            {COLORS.map(([hex, name]) => { const on = embed.color.toUpperCase() === hex; return <button key={hex} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={() => setEmbed({ color: hex })} className="size-[30px] rounded-full p-0" style={{ background: hex, border: `3px solid ${on ? "#fff" : hex}`, boxShadow: on ? `0 0 0 2px ${hex}` : "none" }} />; })}
          </div>
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600">Hex<input aria-label="Cor em hexadecimal" value={embed.color} onChange={(e) => setEmbed({ color: e.target.value.trim() })} className="h-[34px] w-24 rounded-[9px] border border-input bg-white px-2.5 font-mono text-[13px]" /></label>
          {!colorOk && <span role="alert" className="text-xs font-semibold text-[#92400E]">Use o formato #RRGGBB.</span>}
        </Row>
        <Row label="Cantos"><div className="w-[360px] max-w-full"><Segmented label="Cantos" value={embed.corners} onChange={(v) => setEmbed({ corners: v })} options={[{ value: "retos", label: "Retos" }, { value: "suaves", label: "Suaves" }, { value: "arredondados", label: "Arredondados" }]} /></div></Row>
        <Switch name="Usar a fonte do site" desc="O agendamento herda a fonte da página onde for colocado." on={embed.siteFont} onChange={(v) => setEmbed({ siteFont: v })} />
        <Switch name="Mostrar logo e nome no topo" desc="Desligue se o site já mostra a marca logo acima do agendamento." on={embed.header} onChange={(v) => setEmbed({ header: v })} />
        <Switch name="Mostrar a aba Consultar agendamento" desc="Permite consultar, confirmar, cancelar e excluir dados sem sair do site." on={embed.consult} onChange={(v) => setEmbed({ consult: v })} />
      </div>

      <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5"><Title n={3}>Conteúdo e tamanho</Title>
        <Row label="Começar em"><div className="w-[420px] max-w-full"><Segmented label="Começar em" value={embed.start} onChange={(v) => setEmbed({ start: v })} options={[{ value: "todos", label: "Todos os serviços" }, { value: "servico", label: "Um serviço" }, { value: "agenda", label: "Uma agenda" }]} /></div></Row>
        {embed.start === "servico" && (
          <label className="flex max-w-[300px] flex-col gap-1 text-[12.5px] font-bold text-slate-700 md:ml-[132px]">Serviço
            <select value={embed.serviceId ?? ""} onChange={(e) => setEmbed({ serviceId: e.target.value ? Number(e.target.value) : null })} className={selectCls}><option value="">Escolha o serviço</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <span className="text-xs font-medium text-slate-500">O público já começa escolhendo a agenda deste serviço.</span></label>
        )}
        {embed.start === "agenda" && (
          <label className="flex max-w-[300px] flex-col gap-1 text-[12.5px] font-bold text-slate-700 md:ml-[132px]">Agenda
            <select value={embed.agendaSlug} onChange={(e) => setEmbed({ agendaSlug: e.target.value })} className={selectCls}><option value="">Escolha a agenda</option>{agendas.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select>
            <span className="text-xs font-medium text-slate-500">O público já começa escolhendo o dia e o horário desta agenda.</span></label>
        )}
        {embed.format === "quadro" && (
          <Row label="Largura">
            <div className="w-[420px] max-w-full"><Segmented label="Largura" value={embed.width} onChange={(v) => setEmbed({ width: v })} options={[{ value: "auto", label: "Ocupar o espaço disponível" }, { value: "fixa", label: "Largura fixa" }]} /></div>
            {embed.width === "fixa" && <label className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600"><input aria-label="Largura em pixels" value={embed.px} onChange={(e) => setEmbed({ px: e.target.value.replace(/\D/g, "") })} className="h-[34px] w-[72px] rounded-[9px] border border-input bg-white px-2.5 text-[13px]" />px</label>}
          </Row>
        )}
        <span className="text-xs text-slate-500 md:ml-[132px]">A altura se ajusta sozinha ao conteúdo. Funciona a partir de 320 px de largura, inclusive no celular.</span>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5"><Title n={4}>Segurança e integração</Title>
        <div className="flex flex-col gap-1.5">
          <span className="flex flex-col gap-0.5"><strong className="text-[13px]">Sites autorizados</strong><span className="text-xs text-slate-600">O agendamento só abre dentro destes endereços. Use *. para incluir subdomínios, como *.se.gov.br.</span></span>
          <ul aria-label="Sites autorizados" className="flex flex-wrap gap-1.5">
            {draft.embedDomains.map((d) => (
              <li key={d} className="inline-flex h-[30px] items-center gap-1 rounded-full bg-[#EAF1FF] pl-3 pr-1.5 text-[12.5px] font-bold text-[#1D4ED8]">{d}
                <button type="button" aria-label={`Remover ${d}`} onClick={() => patch({ embedDomains: draft.embedDomains.filter((x) => x !== d) })} className="flex size-[22px] items-center justify-center rounded-full text-sm leading-none">×</button></li>
            ))}
          </ul>
          <div className="flex gap-2">
            <input aria-label="Novo site autorizado" value={domain} onChange={(e) => { setDomain(e.target.value); setDomainError(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder="www.exemplo.se.gov.br" className="h-9 w-[300px] max-w-full rounded-[10px] border border-input bg-white px-3 text-[13px]" />
            <Button type="button" variant="outline" onClick={add} className="h-9 rounded-full border-[1.5px] border-dashed border-[#93C5FD] bg-[#F5F8FF] px-3.5 text-[12.5px] font-bold text-[#1D4ED8]">+ Adicionar site</Button>
          </div>
          {(domainError || draft.embedDomains.length === 0) && <span role="alert" className="rounded-lg bg-[#FFFBEB] px-2.5 py-2 text-xs font-semibold text-[#92400E]">{domainError ?? "Adicione pelo menos um site. Sem isso, o agendamento não abre em lugar nenhum."}</span>}
          <span className="text-xs text-slate-500">A conferência é feita pela página que incorpora o agendamento. Ela impede o uso casual em sites não listados, mas não substitui um bloqueio no servidor do site.</span>
        </div>
        <Switch name="Avisar o site quando um agendamento for concluído" desc="Dispara o evento sga:agendamento-concluido com serviço, agenda e data, sem dados pessoais. Serve para medir conversões." on={draft.embedEvents} onChange={(v) => { patch({ embedEvents: v }); setEmbed({ events: v }); }} />
      </div>

      <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5">
        <div className="flex items-center gap-3"><span className="flex-1"><Title n={5}>Código para colar no site</Title></span>
          <div className="w-[300px] max-w-full"><Segmented label="Tipo de código" value={embed.kind} onChange={(v) => setEmbed({ kind: v })} options={[{ value: "script", label: "Script (recomendado)" }, { value: "iframe", label: "iframe" }]} /></div></div>
        <pre aria-label="Código gerado" className="m-0 whitespace-pre-wrap break-all rounded-xl bg-[#0F172A] px-4 py-3.5 font-mono text-xs leading-[1.6] text-slate-200">{code}</pre>
        <span className={cn("rounded-lg px-2.5 py-2 text-xs font-semibold leading-snug", note.warn ? "bg-[#FFFBEB] text-[#92400E]" : "bg-slate-50 text-slate-600")}>{note.text}</span>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void copy()} className={cn("h-9 rounded-full px-4 text-[13px] font-bold", copied && "border border-[#86EFAC] bg-[#F0FDF4] text-[#166534] hover:bg-[#F0FDF4]")}>{copied ? "Código copiado" : "Copiar código"}</Button>
          <Button type="button" variant="outline" asChild className="h-9 rounded-full px-4 text-[13px] font-bold"><a href={embedMailto(code, draft.embedDomains)}>Enviar ao responsável pelo site</a></Button>
          <Link to="/agendar/embed" target="_blank" className="ml-auto flex h-9 items-center rounded-full border border-primary bg-[#EAF1FF] px-4 text-[13px] font-bold text-[#1D4ED8]">Testar o agendamento incorporado</Link>
        </div>
      </div>
    </section>
  );
};
