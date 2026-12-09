import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { identidadeService } from "@/services/identidadeService";
import { ROLE_DESCRICAO_MAX, ROLE_NOME_MAX, roleFormSchema, type Role } from "@/shared/identidade";
import { ApiError } from "@/lib/apiClient";
import { inputCls, textareaCls } from "./crud/fieldClasses";
import { Field, FieldGroupTitle, Notice } from "./crud/fields";
import { identidadeErrorMessage, type IdentidadeScope } from "./identidadeLogic";
import { PermissionMatrix } from "./PermissionMatrix";
import { allEntries, expandKeys, indexByKey, type ModuleGroup } from "./permissionMatrixLogic";

interface RoleFormProps {
  /** Papel em edição; `null` = novo. */
  role: Role | null;
  scope: IdentidadeScope;
  groups: readonly ModuleGroup[];
  teto: ReadonlySet<string> | null;
  /** Sem permissão de gerir: mostra o papel sem permitir alterar. */
  readOnly?: boolean;
  onSaved: (role: Role, created: boolean) => void;
  onCancel: () => void;
}

/** Formulário do painel lateral de Papéis: nome, descrição e a matriz de permissões (com implicações e limites do ator). */
export const RoleForm: React.FC<RoleFormProps> = ({ role, scope, groups, teto, readOnly = false, onSaved, onCancel }) => {
  const [nome, setNome] = useState(role?.nome ?? "");
  const [descricao, setDescricao] = useState(role?.descricao ?? "");
  const [permissoes, setPermissoes] = useState<string[]>(role?.permissoes ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const byKey = useMemo(() => indexByKey(allEntries(groups)), [groups]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || readOnly) return;
    const parsed = roleFormSchema.safeParse({ nome, descricao, permissoes });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const i of parsed.error.issues) { const k = String(i.path[0]); if (!found[k]) found[k] = i.message; }
      setErrors(found);
      document.getElementById(found.nome ? "role-nome" : "role-descricao")?.focus();
      return;
    }
    setErrors({});
    setSaving(true);
    // Envia o fecho: o que foi marcado + o que isso implica (o back também aplica, mas assim o papel salvo fica explícito).
    const body = { nome: parsed.data.nome, descricao: parsed.data.descricao || null, permissoes: [...expandKeys(parsed.data.permissoes, byKey)].sort() };
    try {
      const saved = role ? await identidadeService.updateRole(scope, role.id, body) : await identidadeService.createRole(scope, body);
      onSaved(saved, role === null);
    } catch (err) {
      if (err instanceof ApiError && err.code === "ROLE_NAME_IN_USE") {
        setErrors({ nome: identidadeErrorMessage(err) });
        document.getElementById("role-nome")?.focus();
      } else {
        setErrors({ form: identidadeErrorMessage(err, "Não foi possível salvar o papel.") });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={role ? `Editar papel ${role.nome}` : "Novo papel"} className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="role-nome" label="Nome do papel *" wide error={errors.nome} aside={`${nome.length}/${ROLE_NOME_MAX}`}>
          {(aria) => <Input {...aria} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={ROLE_NOME_MAX} readOnly={readOnly} autoComplete="off" placeholder="Ex.: Recepção" className={inputCls} />}
        </Field>
        <Field id="role-descricao" label="Descrição" wide error={errors.descricao} aside={`${descricao.length}/${ROLE_DESCRICAO_MAX}`} hint="Ajuda a lembrar para que serve o papel.">
          {(aria) => <Textarea {...aria} value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={ROLE_DESCRICAO_MAX} readOnly={readOnly} className={textareaCls} />}
        </Field>
        <FieldGroupTitle title="Permissões" hint="Marque o que quem tem este papel pode fazer. Escrever e gerir incluem ler." />
        <div className="col-span-2">
          <PermissionMatrix mode="set" label="Permissões do papel" groups={groups} teto={teto} readOnly={readOnly || saving} value={permissoes} onChange={setPermissoes} />
        </div>
        {permissoes.length === 0 && !readOnly && <Notice tone="info" role="note">Um papel sem permissões não concede nenhum acesso.</Notice>}
        {readOnly && <Notice tone="info" role="note">Você pode consultar este papel, mas não alterá-lo.</Notice>}
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        {!readOnly && <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : role ? "Salvar papel" : "Criar papel"}</Button>}
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">{readOnly ? "Fechar" : "Cancelar"}</Button>
      </div>
    </form>
  );
};
