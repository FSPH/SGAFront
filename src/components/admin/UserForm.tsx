import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/apiClient";
import { identidadeService } from "@/services/identidadeService";
import { USER_NOME_MAX, usuarioCreateSchema, usuarioEditSchema, type Role, type Usuario } from "@/shared/identidade";
import { PASSWORD_MIN } from "@/shared/auth";
import { inputCls } from "./crud/fieldClasses";
import { CheckCard, Field, FieldGroupTitle, Notice, ToggleRow } from "./crud/fields";
import { buildUserUpdate, identidadeErrorMessage, roleBlockReason, type IdentidadeScope } from "./identidadeLogic";
import { PermissionMatrix } from "./PermissionMatrix";
import {
  allEntries, computeAccess, expandKeys, grantBlockReason, indexByKey, rolesPermissionUnion, type ModuleGroup,
} from "./permissionMatrixLogic";

interface UserFormProps {
  /** Usuário em edição; `null` = novo. */
  user: Usuario | null;
  scope: IdentidadeScope;
  groups: readonly ModuleGroup[];
  /** Teto da empresa quando conhecido (super-admin). */
  teto: ReadonlySet<string> | null;
  roles: readonly Role[];
  /** Id do usuário logado: ninguém altera o próprio acesso. */
  selfId: number | null;
  /** Só administrador (ou super-admin) cria/promove administradores. */
  canManageAdmins: boolean;
  readOnly?: boolean;
  /** Abre um novo usuário já marcado como administrador (atalho "primeiro administrador"). */
  presetAdmin?: boolean;
  onSaved: (user: Usuario, created: boolean) => void;
  onCancel: () => void;
}

/** Formulário do painel lateral de Usuários: dados, administrador, papéis e permissões individuais (herdado/permitir/negar). */
export const UserForm: React.FC<UserFormProps> = ({ user, scope, groups, teto, roles, selfId, canManageAdmins, readOnly = false, presetAdmin = false, onSaved, onCancel }) => {
  const isSelf = user !== null && user.id === selfId;
  const [nome, setNome] = useState(user?.nome ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [senha, setSenha] = useState("");
  const [isAdmin, setIsAdmin] = useState(user?.isEmpresaAdmin ?? presetAdmin);
  const [roleIds, setRoleIds] = useState<number[]>(user?.roleIds ?? []);
  const [grants, setGrants] = useState<string[]>(user?.grants ?? []);
  const [denies, setDenies] = useState<string[]>(user?.denies ?? []);
  const [showOverrides, setShowOverrides] = useState((user?.grants.length ?? 0) + (user?.denies.length ?? 0) > 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const entries = useMemo(() => allEntries(groups), [groups]);
  const byKey = useMemo(() => indexByKey(entries), [entries]);
  const tetoExpanded = useMemo(() => (teto ? expandKeys(teto, byKey) : null), [teto, byKey]);
  const nonGrantable = useMemo(() => new Set(entries.filter((e) => grantBlockReason(e, { teto: tetoExpanded }) !== null).map((e) => e.key)), [entries, tetoExpanded]);
  const grantableCount = entries.length - nonGrantable.size;

  const access = useMemo(
    () => computeAccess({ entries, rolePermissions: rolesPermissionUnion(roles, roleIds), grants, denies, teto: teto, isEmpresaAdmin: isAdmin }),
    [entries, roles, roleIds, grants, denies, teto, isAdmin],
  );

  const accessLocked = readOnly || isSelf || saving;
  const toggleRole = (id: number) => setRoleIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const fail = (found: Record<string, string>) => {
    setErrors(found);
    const first = ["nome", "email", "senhaInicial"].find((k) => found[k]);
    if (first) document.getElementById(`user-${first}`)?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || readOnly) return;
    const found: Record<string, string> = {};
    const values = { nome, email, isEmpresaAdmin: isAdmin, roleIds, grants, denies };
    const parsed = user === null
      ? usuarioCreateSchema.safeParse({ ...values, senhaInicial: senha })
      : usuarioEditSchema.safeParse({ nome, email });
    if (!parsed.success) {
      for (const i of parsed.error.issues) { const k = String(i.path[0]); if (!found[k]) found[k] = i.message; }
      return fail(found);
    }
    setErrors({});
    setSaving(true);
    try {
      if (user === null) {
        onSaved(await identidadeService.createUsuario(scope, parsed.data), true);
      } else {
        const body = buildUserUpdate(user, isSelf ? { ...values, isEmpresaAdmin: user.isEmpresaAdmin, roleIds: user.roleIds, grants: user.grants, denies: user.denies } : values);
        if (Object.keys(body).length === 0) { onCancel(); return; }
        onSaved(await identidadeService.updateUsuario(scope, user.id, body), false);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_IN_USE") fail({ email: identidadeErrorMessage(err) });
      else setErrors({ form: identidadeErrorMessage(err, "Não foi possível salvar o usuário.") });
    } finally {
      setSaving(false);
    }
  };

  const overridesCount = grants.length + denies.length;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={user ? `Editar usuário ${user.nome}` : "Novo usuário"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="user-nome" label="Nome *" wide error={errors.nome} aside={`${nome.length}/${USER_NOME_MAX}`}>
          {(aria) => <Input {...aria} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={USER_NOME_MAX} readOnly={readOnly} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="user-email" label="E-mail *" wide error={errors.email} hint="É o login do usuário.">
          {(aria) => <Input {...aria} type="email" value={email} onChange={(e) => setEmail(e.target.value)} readOnly={readOnly} autoComplete="off" className={inputCls} />}
        </Field>
        {user === null && (
          <Field id="user-senhaInicial" label="Senha provisória *" wide error={errors.senhaInicial} hint={`Mínimo de ${PASSWORD_MIN} caracteres. O usuário troca no primeiro acesso.`}>
            {(aria) => <Input {...aria} type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" className={inputCls} />}
          </Field>
        )}

        <FieldGroupTitle title="Acesso" hint="Administrador, papéis e permissões individuais definem o que a pessoa pode fazer, sempre dentro do teto da empresa." />
        {isSelf && <Notice tone="info" role="note">Você não pode alterar o próprio acesso. Peça a outro administrador.</Notice>}
        <ToggleRow
          label="Administrador da empresa" checked={isAdmin} onChange={setIsAdmin}
          description={!canManageAdmins ? "Somente um administrador da empresa pode promover administradores." : "Parte de todas as permissões do teto da empresa."}
          disabled={accessLocked || !canManageAdmins}
        />

        <FieldGroupTitle title="Papéis" hint={roles.length === 0 ? undefined : "As permissões dos papéis somam-se."} />
        {roles.length === 0 ? (
          <Notice tone="info" role="note">Nenhum papel cadastrado ainda. Crie papéis em Papéis para atribuí-los aqui.</Notice>
        ) : (
          <div role="group" aria-label="Papéis do usuário" className="col-span-2 grid grid-cols-1 gap-1.5">
            {roles.map((r) => {
              const on = roleIds.includes(r.id);
              const reason = on ? null : roleBlockReason(r, nonGrantable);
              return (
                <div key={r.id} title={reason ?? undefined}>
                  <CheckCard checked={on} disabled={accessLocked || reason !== null} onChange={() => toggleRole(r.id)} className="w-full">
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[12.5px] font-bold">{r.nome}</span>
                      <span className="text-[11px] text-slate-500">{r.permissoes.length} {r.permissoes.length === 1 ? "permissão" : "permissões"}{r.descricao ? ` · ${r.descricao}` : ""}</span>
                      {reason && <span className="text-[11px] font-semibold text-[#92400E]">{reason}</span>}
                    </span>
                  </CheckCard>
                </div>
              );
            })}
          </div>
        )}

        <FieldGroupTitle title="Permissões individuais" hint="Opcional. Permita ou negue permissões só para este usuário, além dos papéis." />
        <Notice tone="info" role="status">
          {teto
            ? `Teto da empresa: ${tetoExpanded?.size ?? 0} permissões. `
            : `Você pode conceder ${grantableCount} de ${entries.length} permissões (o teto da empresa é aplicado pelo servidor). `}
          Permissões efetivas deste usuário: {access.effective.size}{teto ? "" : " (estimativa)"}.
        </Notice>
        <div className="col-span-2">
          <button
            type="button" aria-expanded={showOverrides} aria-controls="user-overrides" onClick={() => setShowOverrides((v) => !v)}
            className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-input bg-white px-3 text-left text-[13px] font-bold hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {showOverrides ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
            <span className="flex-1">{showOverrides ? "Ocultar permissões individuais" : "Ajustar permissões individuais"}</span>
            {overridesCount > 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-[11.5px] font-extrabold text-secondary-foreground">{overridesCount} {overridesCount === 1 ? "ajuste" : "ajustes"}</span>}
          </button>
          {showOverrides && (
            <div id="user-overrides" className="mt-2.5">
              <PermissionMatrix
                mode="override" label="Permissões individuais do usuário" groups={groups} teto={teto} readOnly={accessLocked}
                grants={grants} denies={denies} access={access} onChange={(n) => { setGrants(n.grants); setDenies(n.denies); }}
              />
            </div>
          )}
        </div>
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        {!readOnly && <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : user ? "Salvar usuário" : "Criar usuário"}</Button>}
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">{readOnly ? "Fechar" : "Cancelar"}</Button>
      </div>
    </form>
  );
};
