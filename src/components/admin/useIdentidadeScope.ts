import { useCallback, useEffect, useMemo, useState } from "react";
import { identidadeService } from "@/services/identidadeService";
import type { CatalogoPermissoes } from "@/shared/identidade";
import { identidadeErrorMessage, type IdentidadeScope } from "./identidadeLogic";
import { flattenCatalog, type ModuleGroup } from "./permissionMatrixLogic";

export interface IdentidadeScopeData {
  status: "loading" | "error" | "ready";
  error: string | null;
  catalogo: CatalogoPermissoes | null;
  /** Catálogo sem as chaves exclusivas da plataforma, agrupado por módulo. */
  groups: ModuleGroup[];
  /** Teto da empresa (só conhecido no escopo da plataforma); `null` = o back aplica. */
  teto: ReadonlySet<string> | null;
  /** Nome da empresa escolhida (escopo da plataforma). */
  empresaNome: string | null;
  reload: () => void;
}

/** Mantém a mesma referência de escopo enquanto empresa/tipo não mudam (evita refazer as cargas a cada render). */
export function useStableScope(scope: IdentidadeScope): IdentidadeScope {
  const empresaId = scope.kind === "plataforma" ? scope.empresaId : null;
  return useMemo<IdentidadeScope>(() => (empresaId === null ? { kind: "empresa" } : { kind: "plataforma", empresaId }), [empresaId]);
}

/** Catálogo de permissões (e, para o super-admin, o teto da empresa escolhida), recarregado ao trocar de escopo. */
export function useIdentidadeScope(scope: IdentidadeScope): IdentidadeScopeData {
  const empresaId = scope.kind === "plataforma" ? scope.empresaId : null;
  const [state, setState] = useState<Omit<IdentidadeScopeData, "groups" | "reload">>({ status: "loading", error: null, catalogo: null, teto: null, empresaNome: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const sc: IdentidadeScope = empresaId === null ? { kind: "empresa" } : { kind: "plataforma", empresaId };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "loading", error: null, catalogo: null, teto: null, empresaNome: null });
    (async () => {
      try {
        const [catalogo, empresa] = await Promise.all([identidadeService.catalogo(sc), empresaId === null ? null : identidadeService.empresa(empresaId)]);
        if (!cancelled) setState({ status: "ready", error: null, catalogo, teto: empresa ? new Set(empresa.permissoesTeto) : null, empresaNome: empresa?.nome ?? null });
      } catch (e) {
        if (!cancelled) setState({ status: "error", error: identidadeErrorMessage(e, "Não foi possível carregar o catálogo de permissões."), catalogo: null, teto: null, empresaNome: null });
      }
    })();
    return () => { cancelled = true; };
  }, [empresaId, tick]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  const groups = useMemo(() => (state.catalogo ? flattenCatalog(state.catalogo) : []), [state.catalogo]);
  return { ...state, groups, reload };
}
