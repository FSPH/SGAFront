import React, { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { inputCls } from "./crud/fieldClasses";
import { CheckCard, Segmented } from "./crud/fields";
import {
  SOURCE_LABEL, allEntries, countIn, expandKeys, filterGroups, grantBlockReason, indexByKey, moduleAllOn, overrideState, requiredBy,
  setModule, setOverride, togglePermission, type AccessResult, type MatrixFilter, type ModuleGroup, type OverrideState, type PermEntry,
} from "./permissionMatrixLogic";

interface CommonProps {
  /** Catálogo agrupado por módulo (já sem o que não se aplica). */
  groups: readonly ModuleGroup[];
  /** Nome acessível da matriz ("Permissões do papel"). */
  label: string;
  /** Teto da empresa quando conhecido (super-admin): o que está fora fica desabilitado. */
  teto?: ReadonlySet<string> | null;
  readOnly?: boolean;
  /** Altura máxima da lista rolável. */
  maxHeightClass?: string;
}

interface SetProps extends CommonProps {
  mode: "set";
  value: readonly string[];
  onChange: (next: string[]) => void;
}

interface OverrideProps extends CommonProps {
  mode: "override";
  grants: readonly string[];
  denies: readonly string[];
  onChange: (next: { grants: string[]; denies: string[] }) => void;
  /** Resultado efetivo calculado pelo formulário (papéis + individuais + teto). */
  access: AccessResult;
}

export type PermissionMatrixProps = SetProps | OverrideProps;

const FILTER_LABELS: Record<"set" | "override", readonly { value: MatrixFilter; label: string }[]> = {
  set: [{ value: "todas", label: "Todas" }, { value: "marcadas", label: "Marcadas" }, { value: "nao-marcadas", label: "Não marcadas" }],
  override: [{ value: "todas", label: "Todas" }, { value: "marcadas", label: "Alteradas" }, { value: "nao-marcadas", label: "Herdadas" }],
};

const OVERRIDE_OPTIONS: readonly { value: OverrideState; label: string }[] = [
  { value: "inherit", label: "Herdado" }, { value: "allow", label: "Permitir" }, { value: "deny", label: "Negar" },
];

const moduleTitle = (m: string) => m.charAt(0).toUpperCase() + m.slice(1);

/**
 * Matriz de permissões do catálogo, agrupada por módulo. Modo "set": caixa por permissão (papéis e teto da empresa), com
 * implicações coerentes (marcar `escrever` marca `ler`; desmarcar `ler` desmarca `escrever`). Modo "override": herdado/permitir/negar
 * por permissão (usuário) e a permissão efetiva resultante. Permissões que o ator não pode conceder ficam desabilitadas com o motivo.
 */
export const PermissionMatrix: React.FC<PermissionMatrixProps> = (props) => {
  const { groups, label, teto = null, readOnly = false, maxHeightClass = "max-h-[52vh]" } = props;
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MatrixFilter>("todas");

  const entries = useMemo(() => allEntries(groups), [groups]);
  const byKey = useMemo(() => indexByKey(entries), [entries]);
  const total = entries.length;
  const tetoExpanded = useMemo(() => (teto ? expandKeys(teto, byKey) : null), [teto, byKey]);
  const blockReason = (e: PermEntry) => grantBlockReason(e, { teto: tetoExpanded });
  const canAdd = (k: string) => { const e = byKey.get(k); return e ? blockReason(e) === null : false; };

  // Estado exibido (set): fecho das marcadas, para mostrar as implícitas.
  const setValue = props.mode === "set" ? props.value : null;
  const selected = useMemo(() => new Set(setValue ?? []), [setValue]);
  const shown = useMemo(() => expandKeys(selected, byKey), [selected, byKey]);
  const grantsArr = props.mode === "override" ? props.grants : [];
  const deniesArr = props.mode === "override" ? props.denies : [];

  const isOn = (e: PermEntry) => (props.mode === "set" ? shown.has(e.key) : overrideState(e.key, grantsArr, deniesArr) !== "inherit");
  const visible = filterGroups(groups, query, filter, isOn);
  const visibleCount = visible.reduce((n, g) => n + g.entries.length, 0);

  const summary = props.mode === "set"
    ? `${countIn(shown, entries.map((e) => e.key))} de ${total} selecionadas`
    : `${props.access.effective.size} efetivas · ${grantsArr.length} permitidas · ${deniesArr.length} negadas`;

  const renderSet = (e: PermEntry) => {
    if (props.mode !== "set") return null;
    const on = shown.has(e.key);
    const explicit = selected.has(e.key);
    const needed = on && !explicit ? requiredBy(e.key, selected, byKey) : [];
    const reason = blockReason(e);
    const lockedOff = !on && reason !== null;
    const implied = e.implica.map((k) => byKey.get(k)?.descricao ?? k);
    const note = needed.length > 0
      ? `Incluída por ${needed.map((k) => byKey.get(k)?.descricao ?? k).join(", ")}.`
      : lockedOff ? reason : on && reason ? "Você só pode remover esta permissão, não concedê-la de novo." : null;
    return (
      <div key={e.key} title={lockedOff ? (reason ?? undefined) : undefined}>
        <CheckCard
          checked={on} disabled={readOnly || lockedOff || needed.length > 0}
          onChange={() => props.onChange(togglePermission(props.value, e.key, byKey, canAdd))}
          className="w-full"
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-[12.5px] font-bold">{e.descricao}</span>
            <span className="truncate font-mono text-[11px] text-slate-500">{e.key}</span>
            {implied.length > 0 && !note && <span className="text-[11px] text-slate-500">Inclui: {implied.join(", ")}</span>}
            {note && <span className={cn("text-[11px] font-semibold", lockedOff ? "text-[#92400E]" : "text-slate-600")}>{note}</span>}
          </span>
        </CheckCard>
      </div>
    );
  };

  const renderOverride = (e: PermEntry) => {
    if (props.mode !== "override") return null;
    const state = overrideState(e.key, props.grants, props.denies);
    const reason = blockReason(e);
    const source = props.access.source.get(e.key) ?? "nenhuma";
    const effective = props.access.effective.has(e.key);
    // Permitir exige poder conceder; negar só reduz. Quem já permitiu algo que não pode mais conceder pode voltar a "Herdado".
    const disabledOptions: Partial<Record<OverrideState, string>> = readOnly
      ? { inherit: "Somente leitura", allow: "Somente leitura", deny: "Somente leitura" }
      : reason !== null ? { allow: reason } : {};
    const detail = SOURCE_LABEL[source];
    return (
      <div key={e.key} role="group" aria-label={e.descricao} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border px-2.5 py-2", state === "allow" && "border-[#86EFAC] bg-[#F0FDF4]", state === "deny" && "border-[#FCA5A5] bg-[#FEF2F2]", state === "inherit" && "border-border bg-white")}>
        <span className="flex min-w-[180px] flex-1 flex-col">
          <span className="text-[12.5px] font-bold">{e.descricao}</span>
          <span className="truncate font-mono text-[11px] text-slate-500">{e.key}</span>
          <span className={cn("text-[11px] font-bold", effective ? "text-[#166534]" : source === "negada" || source === "fora-teto" ? "text-[#B91C1C]" : "text-slate-500")}>
            {effective ? "Efetiva: sim" : "Efetiva: não"} · {detail}
          </span>
          {reason && state !== "allow" && <span className="text-[11px] font-semibold text-[#92400E]" title={reason}>{reason}</span>}
        </span>
        <Segmented
          label={`Acesso individual: ${e.descricao}`} kind="radio" options={OVERRIDE_OPTIONS} value={state} disabledOptions={disabledOptions}
          onChange={(next) => { const r = setOverride(props.grants, props.denies, e.key, next); props.onChange(r); }}
        />
      </div>
    );
  };

  const moduleActions = (g: ModuleGroup) => {
    if (readOnly) return null;
    const keys = g.entries.map((e) => e.key);
    if (props.mode === "set") {
      const all = moduleAllOn(shown, keys, canAdd);
      const anyAddable = keys.some(canAdd);
      if (!anyAddable && countIn(shown, keys) === 0) return null;
      return (
        <button
          type="button" aria-label={`${all ? "Desmarcar" : "Marcar"} módulo ${g.modulo}`}
          onClick={() => props.onChange(setModule(props.value, keys, !all, byKey, canAdd))}
          className="rounded-full px-2 py-1 text-xs font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >{all ? "Desmarcar módulo" : "Marcar módulo"}</button>
      );
    }
    const changed = keys.filter((k) => grantsArr.includes(k) || deniesArr.includes(k));
    if (changed.length === 0) return null;
    return (
      <button
        type="button" aria-label={`Voltar ao herdado no módulo ${g.modulo}`}
        onClick={() => props.onChange({ grants: grantsArr.filter((k) => !keys.includes(k)), denies: deniesArr.filter((k) => !keys.includes(k)) })}
        className="rounded-full px-2 py-1 text-xs font-bold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >Voltar ao herdado</button>
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <label htmlFor={searchId} className="sr-only">Buscar permissão</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <Input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar permissão ou módulo" autoComplete="off" className={cn(inputCls, "pl-9")} />
        </div>
        <Segmented label="Filtrar permissões" kind="radio" options={FILTER_LABELS[props.mode]} value={filter} onChange={setFilter} />
      </div>
      <p role="status" aria-live="polite" className="text-xs font-bold text-slate-700">
        {summary}{(query || filter !== "todas") && <span className="font-medium text-slate-500"> · mostrando {visibleCount} de {total}</span>}
      </p>
      <div role="region" aria-label={label} tabIndex={0} className={cn("flex flex-col gap-3.5 overflow-y-auto rounded-xl border border-border bg-background/50 p-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring", maxHeightClass)}>
        {visible.length === 0 ? (
          <p className="py-4 text-center text-xs font-semibold text-slate-600">Nenhuma permissão encontrada para este filtro.</p>
        ) : visible.map((g) => {
          const keys = g.entries.map((e) => e.key);
          const count = props.mode === "set" ? countIn(shown, keys) : countIn(props.access.effective, keys);
          return (
            <section key={g.modulo} aria-label={`Módulo ${g.modulo}`} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold text-slate-700">
                  {moduleTitle(g.modulo)} <span className="font-semibold text-slate-500">({count}/{keys.length}{props.mode === "override" ? " efetivas" : ""})</span>
                </h3>
                {moduleActions(g)}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {g.entries.map((e) => (props.mode === "set" ? renderSet(e) : renderOverride(e)))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
