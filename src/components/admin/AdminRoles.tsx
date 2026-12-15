import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Plus, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/apiClient";
import { identidadeService } from "@/services/identidadeService";
import type { Role } from "@/shared/identidade";
import { readPermissions } from "@/utils/routePermissions";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListTable, type Column } from "./crud/ListTable";
import { RowButton } from "./crud/RowActions";
import { inputCls } from "./crud/fieldClasses";
import { filterRoles, identidadeAccess, identidadeErrorMessage, roleInUseMessage, type IdentidadeScope } from "./identidadeLogic";
import { RoleForm } from "./RoleForm";
import { useIdentidadeScope, useStableScope } from "./useIdentidadeScope";

type Panel = { role: Role | null; session: number } | null;

interface AdminRolesProps {
  scope: IdentidadeScope;
  /** Conteúdo acima da lista (seletor de empresa do super-admin). */
  toolbar?: React.ReactNode;
}

/**
 * Papéis (grupos de autorização) da empresa: lista, criar/editar/clonar/excluir e a matriz de permissões. Sem papéis semente:
 * quem tem `papeis.gerir` (ou o super-admin, na empresa escolhida) monta cada papel livremente, dentro do teto da empresa.
 */
export const AdminRoles: React.FC<AdminRolesProps> = ({ scope: scopeProp, toolbar }) => {
  const scope = useStableScope(scopeProp);
  const access = identidadeAccess(readPermissions(), "papeis");
  const { status, error: scopeError, groups, teto, empresaNome, reload } = useIdentidadeScope(scope);
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [toDelete, setToDelete] = useState<Role | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [session, setSession] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRoles(await identidadeService.roles(scope));
    } catch (e) {
      setError(identidadeErrorMessage(e, "Não foi possível carregar os papéis."));
    }
  }, [scope]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const open = (role: Role | null) => { setSession((n) => n + 1); setNotice(null); setFailure(null); setPanel({ role, session: session + 1 }); };
  const sorted = useMemo(() => filterRoles(roles ?? [], query).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [roles, query]);

  const clone = async (r: Role) => {
    if (busy) return;
    setBusy(true); setFailure(null);
    try {
      const copy = await identidadeService.cloneRole(scope, r.id);
      await load();
      setNotice(`Papel "${copy.nome}" criado a partir de "${r.nome}". Ajuste o nome e as permissões.`);
      setSession((n) => n + 1);
      setPanel({ role: copy, session: session + 1 });
    } catch (e) {
      setFailure(identidadeErrorMessage(e, "Não foi possível clonar o papel."));
    } finally { setBusy(false); }
  };

  const remove = async (r: Role) => {
    if (busy) return;
    setToDelete(null);
    setBusy(true); setFailure(null);
    try {
      await identidadeService.deleteRole(scope, r.id);
      if (panel?.role?.id === r.id) setPanel(null);
      setNotice(`O papel "${r.nome}" foi excluído.`);
      await load();
    } catch (e) {
      const inUse = e instanceof ApiError && e.code === "ROLE_IN_USE";
      setFailure(inUse ? roleInUseMessage(r) : identidadeErrorMessage(e, "Não foi possível excluir o papel."));
      if (inUse) void load(); // a contagem de usuários estava desatualizada
    } finally { setBusy(false); }
  };

  const columns: Column<Role>[] = [
    {
      key: "nome", header: "Papel", width: "minmax(0,1.6fr)",
      render: (r) => (
        <span className="flex min-w-0 flex-col">
          <button type="button" onClick={() => open(r)} aria-label={`Abrir papel ${r.nome}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{r.nome}</button>
          {r.descricao && <span className="break-words text-xs text-slate-600">{r.descricao}</span>}
        </span>
      ),
    },
    { key: "perms", header: "Permissões", width: "minmax(0,0.7fr)", render: (r) => <span className="text-slate-700">{r.permissoes.length}</span> },
    { key: "users", header: "Usuários", width: "minmax(0,0.7fr)", hideWhenPanel: true, render: (r) => <span className="text-slate-700">{r.usuarios}</span> },
    {
      key: "actions", header: "Ações", width: "230px", align: "center",
      render: (r) => access.canManage ? (
        <>
          <RowButton tone="edit" onClick={() => open(r)} aria-label={`Editar papel ${r.nome}`}>Editar</RowButton>
          <RowButton tone="neutral" disabled={busy} onClick={() => void clone(r)} aria-label={`Clonar papel ${r.nome}`}><Copy className="size-3" aria-hidden="true" /> Clonar</RowButton>
          <RowButton tone="danger" disabled={busy || r.usuarios > 0} title={r.usuarios > 0 ? roleInUseMessage(r) : undefined} onClick={() => setToDelete(r)} aria-label={`Excluir papel ${r.nome}`}>Excluir</RowButton>
        </>
      ) : <RowButton tone="neutral" onClick={() => open(r)} aria-label={`Ver papel ${r.nome}`}>Ver</RowButton>,
    },
  ];

  const ready = status === "ready" && roles !== null;
  const subtitle = scope.kind === "plataforma"
    ? `Papéis da empresa${empresaNome ? ` ${empresaNome}` : ""}. Cada papel combina livremente as permissões do teto dela.`
    : "Grupos de permissões da sua empresa. Atribua papéis aos usuários para liberar telas e ações.";

  return (
    <AppShell
      title="Papéis"
      subtitle={subtitle}
      actions={access.canManage ? <Button type="button" disabled={!ready} onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Novo papel</Button> : undefined}
    >
      {toolbar}
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      {failure && <p role="alert" className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">{failure}</p>}
      {(scopeError || error) && (
        <div role="alert" className="flex items-center gap-3 rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-red-700">
          <span className="flex-1">{scopeError ?? error}</span>
          <Button type="button" variant="outline" onClick={() => { reload(); void load(); }} className="rounded-full">Tentar novamente</Button>
        </div>
      )}
      <SplitLayout>
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
          {ready && roles.length > 0 && (
            <div className="max-w-sm">
              <label htmlFor="roles-busca" className="sr-only">Buscar papel</label>
              <Input id="roles-busca" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar papel" autoComplete="off" className={inputCls} />
            </div>
          )}
          {!ready && !error && !scopeError ? (
            <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando papéis…</p>
          ) : ready && roles.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><ShieldCheck className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum papel criado</h2>
              <p className="mb-6 text-sm text-slate-600">{access.canManage ? "Crie o primeiro papel e marque as permissões que ele concede." : "Esta empresa ainda não tem papéis."}</p>
              {access.canManage && <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro papel</Button>}
            </div>
          ) : ready && sorted.length === 0 ? (
            <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Nenhum papel encontrado para "{query}".</p>
          ) : ready ? (
            <ListTable label="Papéis" rows={sorted} rowKey={(r) => r.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.role?.id ?? null} onRowClick={(r) => open(r)} />
          ) : null}
        </div>
        {panel && ready && (
          <AsidePanel
            title={panel.role ? (access.canManage ? "Editar papel" : "Papel") : "Novo papel"}
            subtitle="Nome, descrição e as permissões que o papel concede." onClose={() => setPanel(null)} widthClass="lg:w-[560px]"
          >
            <RoleForm
              key={panel.session} role={panel.role} scope={scope} groups={groups} teto={teto} readOnly={!access.canManage}
              onCancel={() => setPanel(null)}
              onSaved={(r, created) => { setNotice(created ? `Papel "${r.nome}" criado.` : `Papel "${r.nome}" salvo. Usuários com ele recebem as mudanças ao renovar a sessão.`); setPanel(null); void load(); }}
            />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDelete !== null} title="Excluir papel?" confirmLabel="Excluir papel" onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && void remove(toDelete)}
        note="Só é possível excluir papéis que nenhum usuário usa. Para tirar o papel de alguém, edite o usuário."
      >
        O papel <strong>{toDelete?.nome}</strong> será excluído. Essa ação não pode ser desfeita.
      </ConfirmDialog>
    </AppShell>
  );
};
