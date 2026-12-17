import React, { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Building2, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { PARTNER_SEARCH_MIN, type PartnerDto, type PartnerRef } from "@/shared/captacaoParceiro";
import { FormField, inputCls } from "../FormField";
import { ParceiroCreateDialog } from "./ParceiroCreateDialog";
import { partnerSubtitle } from "./parceiroLogic";
import { useParceiroSearch } from "./useParceiroSearch";

interface ParceiroPickerProps {
  /** Id do controle (o campo de busca ou, com parceiro escolhido, o botão "Trocar"): o rótulo e o foco de erro apontam para ele. */
  id: string;
  label: string;
  value: PartnerRef | null;
  error?: string;
  hint?: string;
  /** Escolheu (ou cadastrou) um parceiro. */
  onSelect: (partner: PartnerDto) => void;
  /** Quer trocar: limpa a escolha e volta à busca. */
  onClear: () => void;
}

const optionCls = (active: boolean) =>
  `flex min-h-[44px] w-full cursor-pointer flex-col justify-center rounded-lg px-3 py-1.5 text-left ${active ? "bg-emerald-50 outline outline-2 -outline-offset-2 outline-emerald-600" : "hover:bg-slate-100"}`;

/**
 * Seletor de parceiro cadastrado (combobox acessível: setas, Enter, Esc). Só mostra parceiros ATIVOS, busca por nome com
 * debounce e, sem resultado, oferece cadastrar o parceiro num modal sem sair da tela. O parceiro escolhido aparece como
 * cartão com "Trocar".
 */
export const ParceiroPicker: React.FC<ParceiroPickerProps> = ({ id, label, value, error, hint, onSelect, onClear }) => {
  const uid = useId();
  const listboxId = `${uid}-listbox`;
  const promptId = `${uid}-prompt`;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  const [query, setQuery] = useState("");
  const [engaged, setEngaged] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [declinedFor, setDeclinedFor] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<"input" | "change" | null>(null);

  const search = useParceiroSearch(query, value === null && engaged);
  const trimmed = query.trim();
  const items = search.items;
  const active = activeIndex < items.length ? activeIndex : -1;
  const showList = open && (search.status === "loading" || search.status === "error" || (search.status === "ok" && items.length > 0));
  const notFound = search.status === "ok" && items.length === 0 && declinedFor !== trimmed;
  const tooShort = engaged && trimmed.length > 0 && trimmed.length < PARTNER_SEARCH_MIN;

  // Foco depois de trocar entre "busca" e "cartão do parceiro" (o elemento focado some na troca).
  useEffect(() => {
    if (focusAfter.current === "change") changeRef.current?.focus();
    else if (focusAfter.current === "input") inputRef.current?.focus();
    focusAfter.current = null;
  }, [value]);

  const choose = (p: PartnerDto) => {
    focusAfter.current = "change";
    setQuery("");
    setOpen(false);
    setActiveIndex(-1);
    setCreateOpen(false);
    onSelect(p);
  };

  const clear = () => {
    focusAfter.current = "input";
    setEngaged(true);
    setDeclinedFor(null);
    onClear();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) setOpen(true);
        else if (items.length > 0) setActiveIndex(Math.min(items.length - 1, active + 1));
        else setActiveIndex(-1);
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) setOpen(true);
        else if (items.length > 0) setActiveIndex(Math.max(0, active - 1));
        break;
      case "Enter":
        // Nunca deixa o Enter enviar o formulário da campanha que contém o seletor.
        e.preventDefault();
        if (showList && active >= 0) choose(items[active]);
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
        }
        break;
    }
  };

  if (value) {
    return (
      <FormField id={id} label={label} error={error} hint={hint}>
        {(aria) => (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <div className="flex min-w-0 items-start gap-2">
              <Building2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-bold text-slate-800 break-words">{value.name}</p>
                {!value.active && (
                  <p className="flex items-start gap-1 text-xs font-medium text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                    Parceiro inativo: troque por um parceiro ativo ou reative-o na tela Parceiros.
                  </p>
                )}
              </div>
            </div>
            <Button {...aria} ref={changeRef} type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold" aria-label={`Trocar parceiro (${value.name})`} onClick={clear}>
              Trocar
            </Button>
          </div>
        )}
      </FormField>
    );
  }

  return (
    <div className="space-y-2">
      <FormField id={id} label={label} error={error} hint={hint ?? "Busque pelo nome. Só aparecem parceiros ativos."}>
        {(aria) => (
          <Popover open={showList} onOpenChange={(o) => { if (!o) setOpen(false); }}>
            <PopoverAnchor asChild>
              <div className="relative">
                <Input {...aria} ref={inputRef} role="combobox" aria-expanded={showList} aria-autocomplete="list" aria-haspopup="listbox"
                  aria-controls={showList && search.status === "ok" ? listboxId : undefined}
                  aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
                  autoComplete="off" spellCheck={false} value={query} placeholder="Buscar parceiro ou cadastrar novo…" className={inputCls(error)}
                  onFocus={() => { setEngaged(true); setOpen(true); }}
                  onBlur={() => { setOpen(false); setActiveIndex(-1); }}
                  onChange={(e) => { setQuery(e.target.value); setOpen(true); setActiveIndex(-1); }}
                  onKeyDown={onKeyDown} />
                {search.status === "loading" && (
                  <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-500 pointer-events-none" aria-hidden="true" />
                )}
              </div>
            </PopoverAnchor>
            <PopoverContent role="presentation" align="start" sideOffset={4} onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}
              onInteractOutside={(e) => { if (inputRef.current?.contains(e.target as Node)) e.preventDefault(); }}
              className="w-[var(--radix-popover-trigger-width)] max-h-64 gap-0 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-slate-800">
              {search.status === "loading" && <p role="status" className="p-3 text-sm text-slate-600">Buscando parceiros…</p>}
              {search.status === "error" && (
                <div role="alert" className="flex flex-col items-start gap-2 p-3 text-sm text-red-800">
                  <p>{search.error}</p>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={search.retry}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded font-bold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" /> Tentar novamente
                  </button>
                </div>
              )}
              {search.status === "ok" && items.length > 0 && (
                <ul id={listboxId} role="listbox" aria-label={label} className="space-y-0.5">
                  {items.map((p, i) => (
                    <li key={p.id} id={optionId(i)} role="option" aria-selected={i === active} className={optionCls(i === active)}
                      onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActiveIndex(i)} onClick={() => choose(p)}>
                      <span className="text-sm font-bold break-words">{p.name}</span>
                      {partnerSubtitle(p) && <span className="text-xs text-slate-600">{partnerSubtitle(p)}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </PopoverContent>
          </Popover>
        )}
      </FormField>

      <span role="status" className="sr-only">{showList && search.status === "ok" ? `${items.length} parceiro${items.length !== 1 ? "s" : ""} encontrado${items.length !== 1 ? "s" : ""}.` : ""}</span>
      {tooShort && <p className="text-[11px] text-slate-600">Digite ao menos {PARTNER_SEARCH_MIN} letras para buscar.</p>}

      {notFound && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <p id={promptId} role="status">Parceiro não encontrado. Deseja cadastrar um novo parceiro?</p>
          <div role="group" aria-labelledby={promptId} className="flex gap-2">
            <Button type="button" className="min-h-[44px] rounded-xl font-bold" onClick={() => setCreateOpen(true)}>Sim</Button>
            <Button type="button" variant="outline" className="min-h-[44px] rounded-xl font-bold"
              onClick={() => { setDeclinedFor(trimmed); inputRef.current?.focus(); }}>
              Não
            </Button>
          </div>
        </div>
      )}

      <ParceiroCreateDialog open={createOpen} initialName={trimmed} submitLabel="Cadastrar e selecionar"
        onClose={() => { setCreateOpen(false); inputRef.current?.focus(); }}
        onCreated={choose} onUseExisting={choose}
        onCloseAutoFocus={(e) => e.preventDefault()} />
    </div>
  );
};
