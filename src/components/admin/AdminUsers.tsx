import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Search, UserRound } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { identidadeService } from "@/services/identidadeService";
import type { Role, Usuario } from "@/shared/identidade";
import { readLocalSession } from "@/utils/localSession";
import { readPermissions } from "@/utils/routePermissions";
import { AsidePanel, SplitLayout } from "./crud/AsidePanel";
import { ConfirmDialog } from "./crud/ConfirmDialog";
import { ListTable, type Column } from "./crud/ListTable";
import { RowButton } from "./crud/RowActions";
import { StatusChip } from "./crud/StatusChip";
import { Segmented } from "./crud/fields";
import { inputCls } from "./crud/fieldClasses";
import {
  USER_STATUS_OPTIONS, filterUsers, formatDateTime, identidadeAccess, identidadeErrorMessage, isPlatformActor, type IdentidadeScope, type UserStatusFilter,
} from "./identidadeLogic";
import { ResetPasswordDialog } from "./ResetPasswordDialog";
import { UserForm } from "./UserForm";
import { useIdentidadeScope, useStableScope } from "./useIdentidadeScope";

type Panel = { user: Usuario | null; session: number } | null;

interface AdminUsersProps {
  scope: IdentidadeScope;
  /** Conteúdo acima da lista (seletor de empresa do super-admin). */
  toolbar?: React.ReactNode;
  /** Abre o painel de novo usuário já como administrador (atalho do super-admin na tela de Empresas). */
  startNewAdmin?: boolean;
}

/**
 * Usuários da empresa: busca e filtro de situação, criar/editar (dados, administrador, papéis e permissões individuais),
 * ativar/desativar, desbloquear e redefinir senha. O back é a autoridade: a UI esconde e desabilita o que o ator não pode.
 */
export const AdminUsers: React.FC<AdminUsersProps> = ({ scope: scopeProp, toolbar, startNewAdmin = false }) => {
  const scope = useStableScope(scopeProp);
  const permissions = readPermissions();
  const access = identidadeAccess(permissions, "usuarios");
  const session = readLocalSession();
  const selfId = session?.user.id ?? null;
  const canManageAdmins = isPlatformActor(permissions) || session?.user.isEmpresaAdmin === true;
  const { status, error: scopeError, groups, teto, empresaNome, reload } = useIdentidadeScope(scope);

  const [users, setUsers] = useState<Usuario[] | null>(null);
  const [total, setTotal] = useState(0);
  const [roles, setRoles] = useState<Role[]>([]);
  const [rolesDenied, setRolesDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [serverQuery, setServerQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("todos");
  const [panel, setPanel] = useState<Panel>(null);
  const [panelPreset, setPanelPreset] = useState(startNewAdmin);
  const [toDeactivate, setToDeactivate] = useState<Usuario | null>(null);
  const [toReset, setToReset] = useState<Usuario | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [counter, setCounter] = useState(0);

  // Busca no servidor com atraso (a lista tem até 200 por página); o filtro de situação é local.
  useEffect(() => {
    const t = window.setTimeout(() => setServerQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await identidadeService.usuarios(scope, serverQuery);
      setUsers(res.items); setTotal(res.total);
    } catch (e) {
      setError(identidadeErrorMessage(e, "Não foi possível carregar os usuários."));
    }
  }, [scope, serverQuery]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let cancelled = false;
    identidadeService.roles(scope)
      .then((r) => { if (!cancelled) { setRoles(r); setRolesDenied(false); } })
      .catch(() => { if (!cancelled) { setRoles([]); setRolesDenied(true); } }); // sem papeis.ler: só as permissões individuais
    return () => { cancelled = true; };
  }, [scope]);

  const open = (user: Usuario | null, preset = false) => {
    setCounter((n) => n + 1); setNotice(null); setFailure(null); setPanelPreset(preset);
    setPanel({ user, session: counter + 1 });
  };

  // Atalho "Novo administrador" vindo da tela de Empresas: abre o painel assim que o catálogo carregar.
  useEffect(() => {
    if (startNewAdmin && status === "ready" && access.canManage) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCounter((n) => n + 1); setPanelPreset(true); setPanel({ user: null, session: 1000 });
    }
  }, [startNewAdmin, status, access.canManage]);

  const visible = useMemo(() => filterUsers(users ?? [], query, statusFilter), [users, query, statusFilter]);
  const roleNames = useMemo(() => new Map(roles.map((r) => [r.id, r.nome])), [roles]);

  const run = async (u: Usuario, fn: () => Promise<unknown>, okMessage: string) => {
    if (busyId !== null) return;
    setBusyId(u.id); setFailure(null);
    try {
      await fn();
      setNotice(okMessage);
      await load();
    } catch (e) {
      setFailure(identidadeErrorMessage(e));
    } finally { setBusyId(null); }
  };

  const columns: Column<Usuario>[] = [
    {
      key: "nome", header: "Usuário", width: "minmax(0,1.6fr)",
      render: (u) => (
        <span className="flex min-w-0 flex-col">
          <button type="button" onClick={() => open(u)} aria-label={`Abrir usuário ${u.nome}`} className="min-w-0 break-words text-left text-sm font-extrabold hover:underline">{u.nome}{u.id === selfId ? " (você)" : ""}</button>
          <span className="break-all text-xs text-slate-600">{u.email}</span>
        </span>
      ),
    },
    {
      key: "roles", header: "Papéis", width: "minmax(0,1.2fr)", hideWhenPanel: true,
      render: (u) => u.isEmpresaAdmin
        ? <span className="text-slate-700">Todas (administrador)</span>
        : <span className="break-words text-slate-700">{u.roleIds.length === 0 ? "–" : u.roleIds.map((id) => roleNames.get(id) ?? `#${id}`).join(", ")}</span>,
    },
    {
      key: "status", header: "Situação", width: "minmax(0,1.1fr)",
      render: (u) => (
        <>
          <StatusChip tone={u.isActive ? "ok" : "off"}>{u.isActive ? "Ativo" : "Inativo"}</StatusChip>
          {u.bloqueado && <StatusChip tone="warn" className="cursor-help" >Bloqueado</StatusChip>}
          {u.isEmpresaAdmin && <StatusChip tone="info">Admin</StatusChip>}
          {u.mustChangePassword && <StatusChip tone="off">Troca de senha pendente</StatusChip>}
        </>
      ),
    },
    { key: "login", header: "Último acesso", width: "minmax(0,0.9fr)", hideWhenPanel: true, render: (u) => <span className="text-slate-700">{formatDateTime(u.ultimoLoginEm)}</span> },
    {
      key: "actions", header: "Ações", width: "300px", align: "center",
      render: (u) => {
        const self = u.id === selfId;
        const busy = busyId !== null;
        if (!access.canManage) return <RowButton tone="neutral" onClick={() => open(u)} aria-label={`Ver usuário ${u.nome}`}>Ver</RowButton>;
        return (
          <>
            <RowButton tone="edit" disabled={busy} onClick={() => open(u)} aria-label={`Editar usuário ${u.nome}`}>Editar</RowButton>
            <RowButton
              tone={u.isActive ? "warn" : "ok"} disabled={busy || self} title={self ? "Você não pode desativar a própria conta." : undefined}
              onClick={() => (u.isActive ? setToDeactivate(u) : void run(u, () => identidadeService.usuarioAction(scope, u.id, "ativar"), `${u.nome} foi ativado.`))}
              aria-label={`${u.isActive ? "Desativar" : "Ativar"} usuário ${u.nome}`}
            >{u.isActive ? "Desativar" : "Ativar"}</RowButton>
            {u.bloqueado && (
              <RowButton tone="warn" disabled={busy} title={u.bloqueadoAte ? `Bloqueado até ${formatDateTime(u.bloqueadoAte)}` : undefined}
                onClick={() => void run(u, () => identidadeService.usuarioAction(scope, u.id, "desbloquear"), `${u.nome} foi desbloqueado.`)} aria-label={`Desbloquear usuário ${u.nome}`}>Desbloquear</RowButton>
            )}
            <RowButton tone="neutral" disabled={busy || self} title={self ? "Use a troca de senha da sua conta." : undefined} onClick={() => setToReset(u)} aria-label={`Redefinir senha de ${u.nome}`}>Redefinir senha</RowButton>
          </>
        );
      },
    },
  ];

  const ready = status === "ready" && users !== null;
  const subtitle = scope.kind === "plataforma"
    ? `Usuários da empresa${empresaNome ? ` ${empresaNome}` : ""}. Crie o primeiro administrador e os demais acessos.`
    : "Quem acessa o sistema da sua empresa, com papéis e permissões individuais.";

  return (
    <AppShell
      title="Usuários"
      subtitle={subtitle}
      actions={access.canManage ? <Button type="button" disabled={!ready} onClick={() => open(null)} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Novo usuário</Button> : undefined}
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
          {ready && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] max-w-sm flex-1">
                <label htmlFor="users-busca" className="sr-only">Buscar usuário por nome ou e-mail</label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <Input id="users-busca" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nome ou e-mail" autoComplete="off" className={`${inputCls} pl-9`} />
              </div>
              <Segmented label="Filtrar por situação" options={USER_STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
            </div>
          )}
          {!ready && !error && !scopeError ? (
            <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando usuários…</p>
          ) : ready && users.length === 0 && !serverQuery ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><UserRound className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhum usuário cadastrado</h2>
              <p className="mb-6 text-sm text-slate-600">{access.canManage ? "Crie o primeiro usuário e escolha os papéis dele." : "Esta empresa ainda não tem usuários."}</p>
              {access.canManage && <Button type="button" onClick={() => open(null)} className="h-11 rounded-full px-5 font-bold"><Plus aria-hidden="true" /> Criar primeiro usuário</Button>}
            </div>
          ) : ready && visible.length === 0 ? (
            <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Nenhum usuário encontrado com esse filtro.</p>
          ) : ready ? (
            <>
              <ListTable label="Usuários" rows={visible} rowKey={(u) => u.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.user?.id ?? null} dimmed={(u) => !u.isActive} onRowClick={(u) => open(u)} />
              {total > users.length && <p role="note" className="text-xs font-semibold text-slate-600">Mostrando {users.length} de {total} usuários. Use a busca para encontrar os demais.</p>}
            </>
          ) : null}
        </div>
        {panel && ready && (
          <AsidePanel
            title={panel.user ? (access.canManage ? "Editar usuário" : "Usuário") : "Novo usuário"}
            subtitle="Dados, papéis e permissões individuais." onClose={() => setPanel(null)} widthClass="lg:w-[560px]"
          >
            {rolesDenied && <p role="note" className="rounded-lg bg-[#EAF1FF] px-2.5 py-2 text-xs font-semibold text-[#1E3A8A]">Você não tem acesso à lista de papéis: só as permissões individuais podem ser ajustadas.</p>}
            <UserForm
              key={panel.session} user={panel.user} scope={scope} groups={groups} teto={teto} roles={roles} selfId={selfId}
              canManageAdmins={canManageAdmins} readOnly={!access.canManage} presetAdmin={panelPreset}
              onCancel={() => setPanel(null)}
              onSaved={(u, created) => { setNotice(created ? `Usuário ${u.nome} criado. Ele troca a senha provisória no primeiro acesso.` : `Usuário ${u.nome} salvo. Mudanças de acesso valem na próxima renovação da sessão dele.`); setPanel(null); void load(); }}
            />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDeactivate !== null} title="Desativar usuário?" confirmLabel="Desativar usuário" onClose={() => setToDeactivate(null)}
        onConfirm={() => { const u = toDeactivate; setToDeactivate(null); if (u) void run(u, () => identidadeService.usuarioAction(scope, u.id, "desativar"), `${u.nome} foi desativado.`); }}
        note="O usuário perde o acesso na hora e as sessões dele são encerradas. Você pode reativá-lo depois. Administradores só podem ser desativados se a empresa tiver outro administrador ativo."
      >
        <strong>{toDeactivate?.nome}</strong> não poderá mais entrar no sistema.
      </ConfirmDialog>

      <ResetPasswordDialog
        user={toReset} onClose={() => setToReset(null)}
        onSubmit={async (u, novaSenha) => {
          await identidadeService.redefinirSenha(scope, u.id, novaSenha);
          setToReset(null); setNotice(`Senha de ${u.nome} redefinida. Ele troca a senha no próximo acesso.`); await load();
        }}
      />
    </AppShell>
  );
};
