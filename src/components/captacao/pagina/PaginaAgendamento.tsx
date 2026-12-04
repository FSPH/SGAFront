import { useCallback, useEffect, useMemo, useState } from "react";
import { Link2 } from "lucide-react";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { Button } from "@/components/ui/button";
import { RowButton } from "@/components/admin/crud/RowActions";
import { CaptacaoShell } from "@/components/captacao/CaptacaoShell";
import { useCaptacaoCatalog } from "@/components/captacao/useCaptacaoCatalog";
import { apiFields, errorMessage } from "@/components/captacao/captacaoLogic";
import { cn } from "@/lib/utils";
import { captacaoService } from "@/services/captacaoService";
import type { Agenda } from "@/shared/captacao";
import type { BookingPageDto, BookingPageInput } from "@/shared/captacaoPagina";
import { AparenciaTab } from "./AparenciaTab";
import { DEFAULT_EMBED, type EmbedOptions } from "./embedCode";
import { IncorporarTab } from "./IncorporarTab";
import { PaginaPreview } from "./PaginaPreview";
import { RegrasTab, TextosTab } from "./RegrasTextosTabs";
import { ServicosTab } from "./ServicosTab";
import { openAgendasByService, sameInput, tabOfError, toInput, validatePage } from "./paginaLogic";

type Tab = "aparencia" | "servicos" | "regras" | "textos" | "incorporar";
const TABS: { id: Tab; label: string }[] = [
  { id: "aparencia", label: "Aparência" }, { id: "servicos", label: "Serviços exibidos" }, { id: "regras", label: "Regras" }, { id: "textos", label: "Textos" }, { id: "incorporar", label: "Incorporar" },
];

/** /captacao/pagina: configura a página pública de agendamento (aparência, serviços, regras, textos e incorporação). */
export function PaginaAgendamento() {
  const { services, loading: loadingCatalog, error: catalogError } = useCaptacaoCatalog();
  const [dto, setDto] = useState<BookingPageDto | null>(null);
  const [draft, setDraft] = useState<BookingPageInput | null>(null);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("aparencia");
  const [embed, setEmbedState] = useState<EmbedOptions>(DEFAULT_EMBED);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [page, list] = await Promise.all([captacaoService.getBookingPage(), captacaoService.listAgendas()]);
      setDto(page);
      setDraft(toInput(page));
      setEmbedState((e) => ({ ...e, events: page.embedEvents }));
      setAgendas(list);
      setLoadError(null);
    } catch (e) {
      setLoadError(errorMessage(e, "Não foi possível carregar a página de agendamento."));
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const patch = (p: Partial<BookingPageInput>) => { setDraft((d) => (d ? { ...d, ...p } : d)); setSaved(false); setErrors((e) => ({ ...e })); };
  const setEmbed = (p: Partial<EmbedOptions>) => setEmbedState((e) => ({ ...e, ...p }));
  const openByService = useMemo(() => openAgendasByService(agendas), [agendas]);
  const dirty = !!(dto && draft && !sameInput(toInput(dto), draft));
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const publicUrl = `${origin}/#/agendar`;

  const save = async () => {
    if (!draft || saving) return;
    const found = validatePage(draft);
    setErrors(found);
    setFailure(null);
    const bad = tabOfError(found);
    if (bad) { setTab(bad); return; }
    setSaving(true);
    try {
      const next = await captacaoService.updateBookingPage(draft);
      setDto(next);
      setDraft(toInput(next));
      setSaved(true);
    } catch (e) {
      const fields = apiFields(e);
      setErrors(fields);
      const t = tabOfError(fields);
      if (t) setTab(t);
      setFailure(errorMessage(e, "Não foi possível salvar as alterações."));
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(publicUrl); } catch { /* sem permissão: o link continua visível */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const published = draft?.published ?? true;
  const actions = draft && (
    <div className="flex flex-wrap items-center gap-2.5">
      <RowButton tone={published ? "warn" : "ok"} onClick={() => patch({ published: !published })} className="h-[42px] px-[18px] text-sm">{published ? "Tirar do ar" : "Colocar no ar"}</RowButton>
      <Button type="button" onClick={() => void save()} disabled={saving || !dirty} aria-busy={saving || undefined} className="h-[42px] rounded-full px-5 text-sm font-bold">{saving ? "Salvando…" : "Salvar alterações"}</Button>
    </div>
  );

  return (
    <CaptacaoShell
      title="Página de agendamento"
      subtitle="Onde o público escolhe o serviço, a agenda e o horário. As agendas abertas aparecem aqui sozinhas."
      actions={actions}
    >
      <AsyncBlock loading={(!draft && !loadError) || loadingCatalog} error={loadError ?? catalogError} onRetry={() => void load()} skeletonClassName="h-64">
        {draft && dto && (
          <div className="flex flex-col gap-4">
            <p className="flex items-center gap-2.5 text-sm">
              <span className={cn("rounded-full px-3 py-1 text-[12.5px] font-extrabold", published ? "bg-[#DCFCE7] text-[#166534]" : "bg-slate-100 text-slate-600")}>{published ? "No ar" : "Fora do ar"}</span>
              {dirty && <span className="text-xs font-bold text-[#92400E]">Há alterações não salvas.</span>}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 rounded-[14px] border border-border bg-white py-2.5 pl-4 pr-2.5">
              <Link2 className="size-4 text-[#1D4ED8]" aria-hidden="true" />
              <span className="text-[12.5px] font-bold text-slate-600">Link público</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{publicUrl}</span>
              <RowButton tone={copied ? "ok" : "neutral"} onClick={() => void copy()} className="h-[34px] text-[13px]">{copied ? "Link copiado" : "Copiar link"}</RowButton>
              <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="flex h-[34px] items-center rounded-full border border-primary bg-accent px-3.5 text-[13px] font-bold text-secondary-foreground">Abrir página</a>
            </div>
            {saved && <p role="status" className="rounded-[10px] bg-[#F0FDF4] px-3 py-2.5 text-[13px] font-semibold text-[#166534]">Alterações salvas. A página pública já mostra a nova versão.</p>}
            {failure && <p role="alert" className="rounded-[10px] bg-[#FFFBEB] px-3 py-2.5 text-[13px] font-semibold text-[#92400E]">{failure}</p>}

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
              <div className="flex flex-col gap-3.5">
                <div role="tablist" aria-label="Seções" className="grid grid-cols-2 rounded-[14px] border border-border bg-white p-1 md:grid-cols-5">
                  {TABS.map((t) => (
                    <button key={t.id} type="button" role="tab" id={`pg-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`pg-pane-${t.id}`} onClick={() => setTab(t.id)}
                      className={cn("h-[38px] rounded-[10px] text-[13.5px] font-bold", tab === t.id ? "bg-accent text-secondary-foreground" : "text-slate-600")}>{t.label}</button>
                  ))}
                </div>
                <div role="tabpanel" id={`pg-pane-${tab}`} aria-labelledby={`pg-tab-${tab}`}>
                  {tab === "aparencia" && <AparenciaTab draft={draft} patch={patch} errors={errors} />}
                  {tab === "servicos" && <ServicosTab draft={draft} patch={patch} services={services} openByService={openByService} error={errors.serviceIds} />}
                  {tab === "regras" && <RegrasTab draft={draft} patch={patch} errors={errors} confirmTtlMinutes={dto.confirmTtlMinutes} />}
                  {tab === "textos" && <TextosTab draft={draft} patch={patch} errors={errors} />}
                  {tab === "incorporar" && <IncorporarTab draft={draft} patch={patch} embed={embed} setEmbed={setEmbed} services={services} agendas={agendas.filter((a) => a.status === "ACTIVE")} origin={origin} />}
                </div>
              </div>
              {tab !== "incorporar" && <PaginaPreview draft={draft} services={services} openByService={openByService} />}
            </div>
          </div>
        )}
      </AsyncBlock>
    </CaptacaoShell>
  );
}
