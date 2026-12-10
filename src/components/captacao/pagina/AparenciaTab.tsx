import React, { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { Field, Segmented } from "@/components/admin/crud/fields";
import { fileToLogoDataUrl, validateLogoFile } from "@/components/admin/unitLogic";
import { errorMessage } from "../captacaoLogic";
import { PAGE_LIMITS, logoUrlError, type BookingPageInput } from "@/shared/captacaoPagina";
import { Building2 } from "lucide-react";

interface Props {
  draft: BookingPageInput;
  patch: (p: Partial<BookingPageInput>) => void;
  errors: Record<string, string>;
}

type Mode = "arquivo" | "url";
const IMG_URL = /^https:\/\/\S+\.(png|jpe?g|svg|webp)(\?\S*)?$/i;

/** Aba "Aparência": título, apresentação, nome no cabeçalho e logo (arquivo ou endereço). */
export const AparenciaTab: React.FC<Props> = ({ draft, patch, errors }) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("arquivo");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<{ name: string; src: string } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const urlOk = IMG_URL.test(url.trim()) && logoUrlError(url.trim()) === null;
  const next = mode === "arquivo" ? file?.src ?? "" : urlOk ? url.trim() : "";
  const status = mode === "url"
    ? urlOk ? "Endereço reconhecido. Confira a prévia ao lado." : /^http:\/\//i.test(url) ? "Use um endereço seguro, começando com https://." : url ? "Endereço não reconhecido. Ele precisa terminar em .png, .jpg, .svg ou .webp." : "Cole o endereço (https) de uma imagem PNG, JPG, SVG ou WebP."
    : fileError ?? (file ? `Arquivo pronto: ${file.name}.` : "PNG, JPG, SVG ou WebP, até 2 MB. Prefira imagem quadrada com fundo transparente.");

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const problem = validateLogoFile(f);
    if (problem) { setFile(null); setFileError(problem); return; }
    try { setFile({ name: f.name, src: await fileToLogoDataUrl(f, 256) }); setFileError(null); }
    catch (e) { setFile(null); setFileError(errorMessage(e, "Não foi possível ler a imagem.")); }
  };
  const apply = () => { if (next) { patch({ logoUrl: next }); setOpen(false); } };

  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5">
      <div className="flex flex-col gap-0.5"><h2 className="text-base font-extrabold">Aparência</h2><span className="text-[13px] text-slate-600">O que o público vê no topo da página.</span></div>
      <div className="grid gap-3.5">
        <Field id="pg-title" label="Título da página *" error={errors.title}>{(a) => <Input {...a} value={draft.title} maxLength={PAGE_LIMITS.title.max} onChange={(e) => patch({ title: e.target.value })} className={inputCls} />}</Field>
        <Field id="pg-sub" label="Texto de apresentação" hint="Uma frase curta explicando como agendar." error={errors.subtitle}>{(a) => <Input {...a} value={draft.subtitle} maxLength={PAGE_LIMITS.subtitle} onChange={(e) => patch({ subtitle: e.target.value })} className={inputCls} />}</Field>
      </div>
      <div className="grid gap-3.5 md:grid-cols-2">
        <Field id="pg-header" label="Nome no cabeçalho" hint="Vazio usa o nome da unidade." error={errors.headerName}>{(a) => <Input {...a} value={draft.headerName} maxLength={PAGE_LIMITS.headerName} onChange={(e) => patch({ headerName: e.target.value })} className={inputCls} placeholder="Ex.: FSPH · Agendamento online" />}</Field>
        <div className="flex flex-col gap-1 text-xs font-bold text-slate-700">Logo
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 flex-none items-center justify-center rounded-[10px] border border-border">{draft.logoUrl ? <img src={draft.logoUrl} alt="Logo atual" className="size-[30px] object-contain" /> : <Building2 className="size-5 text-slate-400" aria-hidden="true" />}</span>
            <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="h-9 rounded-full px-3.5 text-[12.5px] font-bold">Trocar logo</Button>
            <span className="text-xs font-medium text-slate-500">{draft.logoUrl ? (draft.logoUrl.startsWith("data:") ? "Logo enviada por arquivo." : "Logo carregada de um endereço (URL).") : "Usa a logo da unidade por padrão."}</span>
          </div>
          {errors.logoUrl && <p role="alert" className="text-xs font-bold text-red-700">{errors.logoUrl}</p>}
        </div>
      </div>
      {open && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#BFDBFE] bg-[#F5F8FF] p-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex flex-1 flex-col gap-0.5"><strong className="text-[13.5px]">Trocar logo</strong><span className="text-xs text-slate-600">Envie a imagem do computador ou informe o endereço dela na internet.</span></span>
            <div className="w-full max-w-[320px]"><Segmented label="Origem da logo" value={mode} onChange={setMode} options={[{ value: "arquivo", label: "Enviar arquivo" }, { value: "url", label: "Endereço (URL)" }]} /></div>
          </div>
          {mode === "arquivo" ? (
            <>
              <button type="button" onClick={() => input.current?.click()} className="flex h-[52px] items-center justify-center rounded-xl border-[1.5px] border-dashed border-[#93C5FD] bg-white text-[13px] font-bold text-[#1D4ED8]">{file ? `Trocar arquivo (${file.name})` : "Enviar imagem do computador"}</button>
              <input ref={input} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" aria-label="Arquivo da logo" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            </>
          ) : (
            <Field id="pg-logo-url" label="Endereço da imagem">{(a) => <Input {...a} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://exemplo.se.gov.br/logo.png" className={inputCls} />}</Field>
          )}
          <span role="status" className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600">{status}</span>
          <div className="flex flex-wrap items-center gap-2.5 border-t border-[#DBEAFE] pt-2.5">
            <span className="flex size-12 flex-none items-center justify-center rounded-xl border border-border bg-white">{next ? <img src={next} alt="Prévia da nova logo" className="size-[38px] object-contain" /> : <span className="text-[10.5px] font-bold text-slate-400">Prévia</span>}</span>
            <span className="min-w-0 flex-1 text-[12.5px] text-slate-600">{next ? "Assim a logo aparece no cabeçalho da página." : "A prévia aparece aqui quando a imagem estiver pronta."}</span>
            <Button type="button" variant="ghost" onClick={() => { patch({ logoUrl: null }); setFile(null); setUrl(""); setOpen(false); }} className="h-9 rounded-full px-3.5 text-[12.5px] font-bold text-[#1D4ED8]">Voltar à logo da unidade</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-9 rounded-full px-3.5 text-[12.5px] font-bold">Cancelar</Button>
            <Button type="button" disabled={!next} onClick={apply} className="h-9 rounded-full px-4 text-[12.5px] font-bold">Aplicar logo</Button>
          </div>
        </div>
      )}
    </section>
  );
};
