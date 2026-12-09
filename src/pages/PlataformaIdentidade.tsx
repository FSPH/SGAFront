import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Building2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AdminRoles } from "@/components/admin/AdminRoles";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { identidadeErrorMessage, parseEmpresaParam, type IdentidadeScope } from "@/components/admin/identidadeLogic";
import { selectCls } from "@/components/admin/crud/fieldClasses";
import { identidadeService } from "@/services/identidadeService";
import type { Empresa } from "@/shared/plataforma";

/** Seletor de empresa do super-admin: a escolha vive na URL (?empresa=<id>), então dá para compartilhar/voltar ao mesmo contexto. */
const EmpresaPicker: React.FC<{ empresas: Empresa[]; value: number | null; onChange: (id: number | null) => void }> = ({ empresas, value, onChange }) => (
  <div className="flex max-w-md flex-col gap-1">
    <label htmlFor="plataforma-empresa" className="text-xs font-bold text-slate-700">Empresa</label>
    <select id="plataforma-empresa" className={selectCls} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">Escolha uma empresa…</option>
      {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}{e.isActive ? "" : " (inativa)"}</option>)}
    </select>
  </div>
);

function useEmpresaEscolhida() {
  const [params, setParams] = useSearchParams();
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = parseEmpresaParam(params.get("empresa"));

  useEffect(() => {
    let cancelled = false;
    identidadeService.empresas()
      .then((list) => { if (!cancelled) setEmpresas(list); })
      .catch((e) => { if (!cancelled) setError(identidadeErrorMessage(e, "Não foi possível carregar as empresas.")); });
    return () => { cancelled = true; };
  }, []);

  const setId = (next: number | null) => {
    const q = new URLSearchParams(params);
    if (next === null) q.delete("empresa"); else q.set("empresa", String(next));
    q.delete("novo"); // o atalho "novo administrador" vale só para a abertura
    setParams(q, { replace: true });
  };
  const scope = useMemo<IdentidadeScope | null>(() => (id === null ? null : { kind: "plataforma", empresaId: id }), [id]);
  const known = id !== null && (empresas?.some((e) => e.id === id) ?? true);
  return { empresas, error, id, setId, scope, known, startNewAdmin: params.get("novo") === "admin" };
}

function Gate({ title, subtitle, state }: { title: string; subtitle: string; state: ReturnType<typeof useEmpresaEscolhida> }) {
  return (
    <AppShell title={title} subtitle={subtitle}>
      {state.error && <p role="alert" className="rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-red-700">{state.error}</p>}
      {state.empresas === null && !state.error ? (
        <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando empresas…</p>
      ) : state.empresas ? (
        <>
          <EmpresaPicker empresas={state.empresas} value={state.id} onChange={state.setId} />
          <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Building2 className="size-8 text-primary" aria-hidden="true" /></div>
            <h2 className="mb-2 text-xl font-extrabold">{state.empresas.length === 0 ? "Nenhuma empresa cadastrada" : state.id !== null ? "Empresa não encontrada" : "Escolha uma empresa"}</h2>
            <p className="text-sm text-slate-600">{state.empresas.length === 0 ? "Crie a primeira empresa em Empresas." : "Selecione a empresa para ver e gerir o que pertence a ela."}</p>
          </div>
        </>
      ) : null}
    </AppShell>
  );
}

/** /plataforma/papeis: o super-admin cria os papéis de cada empresa. */
export function PlataformaPapeisPage() {
  const s = useEmpresaEscolhida();
  if (!s.scope || !s.known || !s.empresas) return <Gate title="Papéis das empresas" subtitle="Escolha a empresa para criar e editar os papéis dela." state={s} />;
  return <AdminRoles key={s.id} scope={s.scope} toolbar={<EmpresaPicker empresas={s.empresas} value={s.id} onChange={s.setId} />} />;
}

/** /plataforma/usuarios: o super-admin cria o primeiro administrador e os demais usuários de cada empresa. */
export function PlataformaUsuariosPage() {
  const s = useEmpresaEscolhida();
  if (!s.scope || !s.known || !s.empresas) return <Gate title="Usuários das empresas" subtitle="Escolha a empresa para gerir os usuários dela." state={s} />;
  return <AdminUsers key={s.id} scope={s.scope} startNewAdmin={s.startNewAdmin} toolbar={<EmpresaPicker empresas={s.empresas} value={s.id} onChange={s.setId} />} />;
}
