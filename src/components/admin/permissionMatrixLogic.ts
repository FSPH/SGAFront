import type { CatalogoPermissoes, Permissao } from "@/shared/identidade";

/**
 * Lógica pura da matriz de permissões (papéis, teto da empresa e permissões individuais do usuário).
 * Espelha as regras do back (SGABack/src/modules/identidade/domain/effectivePermissions.ts): `escrever`/`gerir` implicam `ler`;
 * negar uma chave derruba quem a implica; o teto também é expandido pelas implicações. O back continua sendo a autoridade.
 */

export interface PermEntry extends Permissao {
  modulo: string;
}

export interface ModuleGroup {
  modulo: string;
  entries: PermEntry[];
}

export function flattenCatalog(cat: CatalogoPermissoes, opts: { includePlatformOnly?: boolean } = {}): ModuleGroup[] {
  return cat.modulos
    .map((m) => ({
      modulo: m.modulo,
      entries: m.permissoes.filter((p) => opts.includePlatformOnly || !p.platformOnly).map((p) => ({ ...p, modulo: m.modulo })),
    }))
    .filter((g) => g.entries.length > 0);
}

export const allEntries = (groups: readonly ModuleGroup[]): PermEntry[] => groups.flatMap((g) => g.entries);
export const indexByKey = (entries: readonly PermEntry[]): Map<string, PermEntry> => new Map(entries.map((e) => [e.key, e]));

const sorted = (set: Iterable<string>): string[] => [...new Set(set)].sort();

/** Fecho: as chaves + tudo o que elas implicam (só chaves do catálogo). */
export function expandKeys(keys: Iterable<string>, byKey: ReadonlyMap<string, PermEntry>): Set<string> {
  const out = new Set<string>();
  const visit = (k: string) => {
    if (out.has(k)) return;
    out.add(k);
    for (const i of byKey.get(k)?.implica ?? []) if (byKey.has(i)) visit(i);
  };
  for (const k of keys) visit(k);
  return out;
}

/** Chaves (do conjunto) que implicam `key`, direta ou transitivamente (inclui `key`). */
function dependentsOf(key: string, byKey: ReadonlyMap<string, PermEntry>): Set<string> {
  const out = new Set<string>([key]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of byKey.values()) {
      if (!out.has(e.key) && e.implica.some((i) => out.has(i))) { out.add(e.key); grew = true; }
    }
  }
  return out;
}

/** Quem, entre as chaves marcadas, exige `key` (ex.: 'cadastros.salas.ler' é exigida por 'cadastros.salas.escrever'). */
export function requiredBy(key: string, selected: Iterable<string>, byKey: ReadonlyMap<string, PermEntry>): string[] {
  const sel = new Set(selected);
  const deps = dependentsOf(key, byKey);
  deps.delete(key);
  return [...deps].filter((k) => sel.has(k)).sort();
}

/** Marca/desmarca uma permissão mantendo as implicações coerentes. `canAdd` decide o que o ator pode marcar. */
export function togglePermission(
  selected: readonly string[], key: string, byKey: ReadonlyMap<string, PermEntry>, canAdd: (k: string) => boolean = () => true,
): string[] {
  const current = new Set(selected);
  if (current.has(key)) {
    // Desmarcar: quem depende desta cai junto (desmarcar 'ler' derruba 'escrever').
    for (const d of dependentsOf(key, byKey)) current.delete(d);
    return sorted(current);
  }
  if (requiredBy(key, selected, byKey).length > 0) return sorted(current); // implícita: só some se quem a exige sumir
  if (!canAdd(key)) return sorted(current);
  current.add(key);
  for (const i of expandKeys([key], byKey)) if (canAdd(i)) current.add(i);
  return sorted(current);
}

/** "Marcar módulo": liga tudo o que o ator pode conceder; se já estiver tudo ligado, desliga o módulo. */
export function setModule(
  selected: readonly string[], keys: readonly string[], on: boolean, byKey: ReadonlyMap<string, PermEntry>, canAdd: (k: string) => boolean = () => true,
): string[] {
  const current = new Set(selected);
  if (on) {
    for (const k of keys) {
      if (!canAdd(k)) continue;
      current.add(k);
      for (const i of expandKeys([k], byKey)) if (canAdd(i)) current.add(i);
    }
    return sorted(current);
  }
  for (const k of keys) for (const d of dependentsOf(k, byKey)) current.delete(d);
  return sorted(current);
}

/** Todas as permissões (concedíveis) do módulo estão marcadas? */
export function moduleAllOn(selected: ReadonlySet<string>, keys: readonly string[], canAdd: (k: string) => boolean = () => true): boolean {
  const addable = keys.filter(canAdd);
  return addable.length > 0 && addable.every((k) => selected.has(k));
}

export const countIn = (selected: ReadonlySet<string>, keys: readonly string[]): number => keys.filter((k) => selected.has(k)).length;

/** Minúsculas e sem acento, para a busca. */
export const normalizeText = (s: string): string => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type MatrixFilter = "todas" | "marcadas" | "nao-marcadas";

/** Filtra a lista por texto (chave, descrição ou módulo) e por estado (marcadas/não marcadas). Módulos sem resultado somem. */
export function filterGroups(
  groups: readonly ModuleGroup[], query: string, filter: MatrixFilter, isOn: (e: PermEntry) => boolean,
): ModuleGroup[] {
  const q = normalizeText(query);
  return groups
    .map((g) => ({
      modulo: g.modulo,
      entries: g.entries.filter((e) => {
        if (filter === "marcadas" && !isOn(e)) return false;
        if (filter === "nao-marcadas" && isOn(e)) return false;
        if (!q) return true;
        return normalizeText(`${e.key} ${e.descricao} ${e.modulo}`).includes(q);
      }),
    }))
    .filter((g) => g.entries.length > 0);
}

export interface DisableContext {
  /** Teto da empresa quando conhecido (super-admin); `null` = desconhecido (o back aplica). */
  teto: ReadonlySet<string> | null;
}

/** Por que o ator NÃO pode conceder esta permissão (texto para tooltip e legenda), ou `null` se pode. */
export function grantBlockReason(entry: PermEntry, ctx: DisableContext): string | null {
  if (entry.platformOnly) return "Exclusiva da plataforma: não pode ser atribuída a uma empresa.";
  if (ctx.teto && !ctx.teto.has(entry.key)) return "Fora do teto de permissões da empresa.";
  if (entry.concedivel === false) return "Você não pode conceder esta permissão: ela está fora do teto da empresa ou você não a possui.";
  return null;
}

// ── Permissão efetiva (espelho do back) ──────────────────────────────────────

export interface AccessInput {
  entries: readonly PermEntry[];
  rolePermissions: Iterable<string>;
  grants: Iterable<string>;
  denies: Iterable<string>;
  /** `null` = teto desconhecido (sem corte). */
  teto: Iterable<string> | null;
  isEmpresaAdmin: boolean;
}

export type EffectiveSource = "admin" | "papel" | "permitida" | "implicada" | "negada" | "fora-teto" | "nenhuma";

export interface AccessResult {
  /** Permissões efetivas resultantes. */
  effective: Set<string>;
  /** Origem/motivo de cada chave do catálogo. */
  source: Map<string, EffectiveSource>;
}

export function computeAccess(input: AccessInput): AccessResult {
  const byKey = indexByKey(input.entries);
  const inCatalog = (k: string) => byKey.has(k) && !byKey.get(k)!.platformOnly;
  const roleSet = new Set([...input.rolePermissions].filter(inCatalog));
  const grantSet = new Set([...input.grants].filter(inCatalog));
  const base = input.isEmpresaAdmin ? input.entries.filter((e) => !e.platformOnly).map((e) => e.key) : [...roleSet, ...grantSet];
  const granted = expandKeys(base, byKey);

  const denied = new Set<string>();
  for (const d of input.denies) {
    denied.add(d);
    for (const k of granted) if (byKey.get(k)?.implica.includes(d)) denied.add(k);
  }
  const teto = input.teto === null ? null : expandKeys(input.teto, byKey);

  const effective = new Set<string>();
  const source = new Map<string, EffectiveSource>();
  for (const e of input.entries) {
    const k = e.key;
    let s: EffectiveSource = "nenhuma";
    if (e.platformOnly) s = "nenhuma";
    else if (denied.has(k)) s = "negada";
    else if (granted.has(k) && teto && !teto.has(k)) s = "fora-teto";
    else if (granted.has(k)) {
      s = input.isEmpresaAdmin ? "admin" : grantSet.has(k) ? "permitida" : roleSet.has(k) ? "papel" : "implicada";
      effective.add(k);
    }
    source.set(k, s);
  }
  return { effective, source };
}

export const SOURCE_LABEL: Record<EffectiveSource, string> = {
  admin: "Administrador da empresa",
  papel: "Vem de um papel",
  permitida: "Permitida para este usuário",
  implicada: "Implícita em outra permissão",
  negada: "Negada para este usuário",
  "fora-teto": "Fora do teto da empresa",
  nenhuma: "Sem acesso",
};

// ── Estados individuais do usuário: herdado / permitir / negar ───────────────

export type OverrideState = "inherit" | "allow" | "deny";

export function overrideState(key: string, grants: readonly string[], denies: readonly string[]): OverrideState {
  if (denies.includes(key)) return "deny";
  if (grants.includes(key)) return "allow";
  return "inherit";
}

/** Troca o estado de uma permissão; grant e deny nunca coexistem (o back responde 422 GRANT_DENY_CONFLICT). */
export function setOverride(
  grants: readonly string[], denies: readonly string[], key: string, state: OverrideState,
): { grants: string[]; denies: string[] } {
  const g = grants.filter((k) => k !== key);
  const d = denies.filter((k) => k !== key);
  if (state === "allow") g.push(key);
  if (state === "deny") d.push(key);
  return { grants: sorted(g), denies: sorted(d) };
}

/** União das permissões dos papéis escolhidos. */
export function rolesPermissionUnion(roles: readonly { id: number; permissoes: readonly string[] }[], roleIds: readonly number[]): Set<string> {
  const out = new Set<string>();
  for (const r of roles) if (roleIds.includes(r.id)) for (const p of r.permissoes) out.add(p);
  return out;
}
