import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Building2, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AsidePanel, SplitLayout } from "@/components/admin/crud/AsidePanel";
import { ConfirmDialog } from "@/components/admin/crud/ConfirmDialog";
import { ListTable, type Column } from "@/components/admin/crud/ListTable";
import { RowButton } from "@/components/admin/crud/RowActions";
import { ActiveChip } from "@/components/admin/crud/StatusChip";
import { Field, FieldGroupTitle, Notice } from "@/components/admin/crud/fields";
import { IDENTIDADE_ROUTES, empresaErrorField, identidadeErrorMessage, platformScopeLink } from "@/components/admin/identidadeLogic";
import { PermissionMatrix } from "@/components/admin/PermissionMatrix";
import { flattenCatalog, type ModuleGroup } from "@/components/admin/permissionMatrixLogic";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { maskCNPJ } from "@/lib/masks";
import { apiClient } from "@/lib/apiClient";
import { identidadeService } from "@/services/identidadeService";
import { catalogoPermissoesSchema, empresaTetoSchema } from "@/shared/identidade";
import { empresaCreateSchema, empresaListSchema, type Empresa } from "@/shared/plataforma";

/** Tela mínima do super-admin: lista e cria Empresas Operadoras (com teto de permissões e o primeiro administrador). */
function EmpresaForm({ groups, onSaved, onCancel }: { groups: ModuleGroup[]; onSaved: (e: Empresa) => void; onCancel: () => void }) {
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [adminNome, setAdminNome] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [teto, setTeto] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = empresaCreateSchema.safeParse({
      nome, slug, cnpj, permissoesTeto: teto, admin: { nome: adminNome, email: adminEmail, senhaInicial: senha },
    });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) { const k = i.path.join("."); if (!found[k]) found[k] = i.message; }
    setErrors(found);
    if (!parsed.success) {
      const first = ["nome", "slug", "admin.nome", "admin.email", "admin.senhaInicial"].find((k) => found[k]);
      document.getElementById(`emp-${first}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient<{ empresa: Empresa }>("/api/platform/empresas", { method: "POST", body: JSON.stringify(parsed.data) });
      onSaved(res.empresa);
    } catch (err) {
      const field = empresaErrorField(err);
      if (field) { setErrors({ [field.field]: field.message }); document.getElementById(`emp-${field.field}`)?.focus(); }
      else setErrors({ form: identidadeErrorMessage(err, "Não foi possível criar a empresa.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label="Nova empresa" className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-3">
        <Field id="emp-nome" label="Nome da empresa *" wide error={errors.nome}>
          {(aria) => <Input {...aria} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="emp-slug" label="Identificador (slug) *" error={errors.slug} hint="Usado no login da empresa.">
          {(aria) => <Input {...aria} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} autoCapitalize="none" spellCheck={false} placeholder="minha-empresa" className={inputCls} />}
        </Field>
        <Field id="emp-cnpj" label="CNPJ" error={errors.cnpj} hint="Opcional. Informe os 14 dígitos.">
          {(aria) => <Input {...aria} value={cnpj} onChange={(e) => setCnpj(maskCNPJ(e.target.value))} inputMode="numeric" placeholder="00.000.000/0000-00" maxLength={18} className={inputCls} />}
        </Field>
        <FieldGroupTitle title="Primeiro administrador" hint="Recebe todas as permissões do teto e troca a senha no primeiro acesso." />
        <Field id="emp-admin.nome" label="Nome *" wide error={errors["admin.nome"]}>
          {(aria) => <Input {...aria} value={adminNome} onChange={(e) => setAdminNome(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="emp-admin.email" label="E-mail *" error={errors["admin.email"]}>
          {(aria) => <Input {...aria} type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} autoComplete="off" className={inputCls} />}
        </Field>
        <Field id="emp-admin.senhaInicial" label="Senha provisória *" error={errors["admin.senhaInicial"]} hint="Mínimo de 10 caracteres.">
          {(aria) => <Input {...aria} type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" className={inputCls} />}
        </Field>
        <FieldGroupTitle title="Teto de permissões" hint="O que a empresa pode usar. Papéis e usuários ficam limitados a este teto." />
        <div className="col-span-2"><PermissionMatrix mode="set" label="Teto de permissões da empresa" groups={groups} value={teto} onChange={setTeto} readOnly={saving} /></div>
        {errors.permissoesTeto && <p role="alert" className="col-span-2 text-xs font-bold text-red-700">{errors.permissoesTeto}</p>}
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Criando…" : "Criar empresa"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
}

/** Editar o teto de permissões de uma empresa (a mesma matriz de papéis; o que sai do teto deixa de valer para papéis e usuários). */
function TetoForm({ empresa, groups, onSaved, onCancel }: { empresa: Empresa; groups: ModuleGroup[]; onSaved: (e: Empresa) => void; onCancel: () => void }) {
  const [teto, setTeto] = useState<string[]>(empresa.permissoesTeto);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const removed = empresa.permissoesTeto.filter((k) => !teto.includes(k)).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = empresaTetoSchema.safeParse({ permissoes: teto });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Teto inválido."); return; }
    setError(null);
    setSaving(true);
    try {
      onSaved(await identidadeService.setEmpresaTeto(empresa.id, parsed.data.permissoes));
    } catch (err) {
      setError(identidadeErrorMessage(err, "Não foi possível salvar o teto."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={`Teto de permissões de ${empresa.nome}`} className="flex flex-col gap-3.5">
      <PermissionMatrix mode="set" label="Teto de permissões da empresa" groups={groups} value={teto} onChange={setTeto} readOnly={saving} />
      {removed > 0 && <Notice tone="warn" role="note">{removed} {removed === 1 ? "permissão sai" : "permissões saem"} do teto: papéis e usuários da empresa deixam de tê-las, mesmo que continuem marcadas.</Notice>}
      {error && <Notice tone="warn" role="alert">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" loading={saving} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Salvando…" : "Salvar teto"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
}

type Panel = { kind: "nova"; n: number } | { kind: "teto"; empresa: Empresa } | null;

export default function PlataformaEmpresasPage() {
  const navigate = useNavigate();
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null);
  const [groups, setGroups] = useState<ModuleGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [toDeactivate, setToDeactivate] = useState<Empresa | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [counter, setCounter] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, cat] = await Promise.all([
        apiClient<unknown>("/api/platform/empresas"),
        apiClient<unknown>("/api/platform/permissoes"),
      ]);
      setEmpresas(empresaListSchema.parse(list).items);
      setGroups(flattenCatalog(catalogoPermissoesSchema.parse(cat)));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar as empresas."));
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const toggleActive = async (e: Empresa) => {
    if (busyId !== null) return;
    setBusyId(e.id); setFailure(null); setNotice(null);
    try {
      await identidadeService.setEmpresaAtiva(e.id, !e.isActive);
      setNotice(e.isActive ? `A empresa ${e.nome} foi desativada: ninguém dela consegue entrar.` : `A empresa ${e.nome} foi ativada.`);
      await load();
    } catch (err) {
      setFailure(identidadeErrorMessage(err, "Não foi possível alterar a situação da empresa."));
    } finally { setBusyId(null); }
  };

  const go = (path: string, e: Empresa, extra?: Record<string, string>) => navigate(platformScopeLink(path, e.id, extra));
  const sorted = useMemo(() => [...(empresas ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [empresas]);

  const columns: Column<Empresa>[] = [
    { key: "nome", header: "Empresa", width: "minmax(0,1.3fr)", render: (e) => <strong className="break-words text-sm font-extrabold">{e.nome}</strong> },
    { key: "slug", header: "Identificador", width: "minmax(0,0.9fr)", render: (e) => <span className="text-slate-700">{e.slug}</span> },
    { key: "cnpj", header: "CNPJ", width: "minmax(0,0.9fr)", hideWhenPanel: true, render: (e) => <span className="text-slate-700">{e.cnpj ? maskCNPJ(e.cnpj) : "–"}</span> },
    { key: "teto", header: "Teto", width: "minmax(0,0.5fr)", render: (e) => <span className="text-slate-700">{e.permissoesTeto.length}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.6fr)", render: (e) => <ActiveChip active={e.isActive} feminine /> },
    {
      key: "actions", header: "Ações", width: "minmax(0,2fr)", align: "center",
      render: (e) => {
        const busy = busyId !== null;
        return (
          <>
            <RowButton tone="edit" disabled={busy || !groups} onClick={() => { setNotice(null); setPanel({ kind: "teto", empresa: e }); }} aria-label={`Editar teto de permissões de ${e.nome}`}>Teto</RowButton>
            <RowButton tone="neutral" onClick={() => go(IDENTIDADE_ROUTES.plataformaPapeis, e)} aria-label={`Papéis de ${e.nome}`}>Papéis</RowButton>
            <RowButton tone="neutral" onClick={() => go(IDENTIDADE_ROUTES.plataformaUsuarios, e)} aria-label={`Usuários de ${e.nome}`}>Usuários</RowButton>
            <RowButton tone="neutral" onClick={() => go(IDENTIDADE_ROUTES.plataformaUsuarios, e, { novo: "admin" })} aria-label={`Criar administrador de ${e.nome}`}>Novo admin</RowButton>
            <RowButton tone={e.isActive ? "warn" : "ok"} disabled={busy} onClick={() => (e.isActive ? setToDeactivate(e) : void toggleActive(e))} aria-label={`${e.isActive ? "Desativar" : "Ativar"} empresa ${e.nome}`}>{e.isActive ? "Desativar" : "Ativar"}</RowButton>
          </>
        );
      },
    },
  ];

  return (
    <AppShell
      title="Empresas operadoras"
      subtitle="Cada empresa tem o próprio teto de permissões, os próprios papéis e o primeiro administrador, criado aqui."
      actions={<Button type="button" disabled={!groups} onClick={() => { setNotice(null); setCounter((n) => n + 1); setPanel({ kind: "nova", n: counter + 1 }); }} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Nova empresa</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
      {failure && <p role="alert" className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">{failure}</p>}
      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-semibold text-red-700">
          <span className="flex-1">{error}</span>
          <Button type="button" variant="outline" onClick={() => void load()} className="rounded-full">Tentar novamente</Button>
        </div>
      )}
      <SplitLayout>
        <div className="w-full min-w-0 flex-1">
          {empresas === null && !error ? (
            <p role="status" className="rounded-[14px] border border-border bg-card p-8 text-center text-sm text-slate-600">Carregando empresas…</p>
          ) : empresas && empresas.length === 0 ? (
            <div className="rounded-[14px] border-2 border-dashed border-border bg-card p-12 text-center">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-accent"><Building2 className="size-8 text-primary" aria-hidden="true" /></div>
              <h2 className="mb-2 text-xl font-extrabold">Nenhuma empresa cadastrada</h2>
              <p className="text-sm text-slate-600">Crie a primeira empresa operadora e o administrador dela.</p>
            </div>
          ) : empresas ? (
            <ListTable label="Empresas" rows={sorted} rowKey={(e) => e.id} columns={columns} panelOpen={panel !== null} selectedKey={panel?.kind === "teto" ? panel.empresa.id : null} dimmed={(e) => !e.isActive} onRowClick={(e) => { setNotice(null); setPanel({ kind: "teto", empresa: e }); }} />
          ) : null}
        </div>
        {panel?.kind === "nova" && groups && (
          <AsidePanel title="Nova empresa" subtitle="Empresa, primeiro administrador e teto de permissões." onClose={() => setPanel(null)} widthClass="lg:w-[520px]">
            <EmpresaForm key={panel.n} groups={groups} onCancel={() => setPanel(null)} onSaved={(e) => { setNotice(`Empresa ${e.nome} criada. O administrador entra com o identificador "${e.slug}" e troca a senha no primeiro acesso.`); setPanel(null); void load(); }} />
          </AsidePanel>
        )}
        {panel?.kind === "teto" && groups && (
          <AsidePanel title={`Teto de ${panel.empresa.nome}`} subtitle="O máximo que a empresa pode usar. Papéis e usuários ficam limitados a ele." onClose={() => setPanel(null)} widthClass="lg:w-[520px]">
            <TetoForm key={panel.empresa.id} empresa={panel.empresa} groups={groups} onCancel={() => setPanel(null)} onSaved={(e) => { setNotice(`Teto de ${e.nome} salvo (${e.permissoesTeto.length} permissões). Usuários da empresa recebem a mudança ao renovar a sessão.`); setPanel(null); void load(); }} />
          </AsidePanel>
        )}
      </SplitLayout>

      <ConfirmDialog
        open={toDeactivate !== null} title="Desativar empresa?" confirmLabel="Desativar empresa" onClose={() => setToDeactivate(null)}
        onConfirm={() => { const e = toDeactivate; setToDeactivate(null); if (e) void toggleActive(e); }}
        note="Os dados são mantidos e você pode reativar a empresa depois."
      >
        Ninguém da empresa <strong>{toDeactivate?.nome}</strong> conseguirá entrar enquanto ela estiver desativada.
      </ConfirmDialog>
    </AppShell>
  );
}
