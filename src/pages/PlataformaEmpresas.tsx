import { useCallback, useEffect, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AsidePanel, SplitLayout } from "@/components/admin/crud/AsidePanel";
import { ListTable, type Column } from "@/components/admin/crud/ListTable";
import { ActiveChip } from "@/components/admin/crud/StatusChip";
import { CheckCard, Field, FieldGroupTitle, Notice } from "@/components/admin/crud/fields";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { errorMessage } from "@/components/captacao/captacaoLogic";
import { apiClient } from "@/lib/apiClient";
import { catalogoSchema, empresaCreateSchema, empresaListSchema, type Catalogo, type Empresa } from "@/shared/plataforma";

/** Tela mínima do super-admin: lista e cria Empresas Operadoras (com teto de permissões e o primeiro administrador). */
function EmpresaForm({ catalogo, onSaved, onCancel }: { catalogo: Catalogo; onSaved: (e: Empresa) => void; onCancel: () => void }) {
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [adminNome, setAdminNome] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [teto, setTeto] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const keysOf = (m: Catalogo["modulos"][number]) => m.permissoes.filter((p) => !p.platformOnly).map((p) => p.key);
  const toggle = (k: string) => setTeto((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]));
  const toggleModule = (keys: string[]) => setTeto((t) => (keys.every((k) => t.includes(k)) ? t.filter((x) => !keys.includes(x)) : [...new Set([...t, ...keys])]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = empresaCreateSchema.safeParse({
      nome, slug, cnpj: cnpj || undefined, permissoesTeto: teto, admin: { nome: adminNome, email: adminEmail, senhaInicial: senha },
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
      setErrors({ form: errorMessage(err, "Não foi possível criar a empresa.") });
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
        <Field id="emp-cnpj" label="CNPJ" error={errors.cnpj}>
          {(aria) => <Input {...aria} value={cnpj} onChange={(e) => setCnpj(e.target.value)} inputMode="numeric" className={inputCls} />}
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
        {catalogo.modulos.map((m) => {
          const keys = keysOf(m);
          if (keys.length === 0) return null;
          const all = keys.every((k) => teto.includes(k));
          return (
            <div key={m.modulo} role="group" aria-label={m.modulo} className="col-span-2 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold capitalize text-slate-700">{m.modulo}</span>
                <button type="button" onClick={() => toggleModule(keys)} className="text-xs font-bold text-primary hover:underline">{all ? "Desmarcar todas" : "Marcar todas"}</button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {m.permissoes.filter((p) => !p.platformOnly).map((p) => (
                  <CheckCard key={p.key} checked={teto.includes(p.key)} onChange={() => toggle(p.key)}>
                    <span className="flex min-w-0 flex-col"><span className="text-[12.5px] font-bold">{p.descricao}</span><span className="truncate text-[11px] text-slate-500">{p.key}</span></span>
                  </CheckCard>
                ))}
              </div>
            </div>
          );
        })}
        {errors.permissoesTeto && <p role="alert" className="col-span-2 text-xs font-bold text-red-700">{errors.permissoesTeto}</p>}
        {errors.form && <Notice tone="warn" role="alert">{errors.form}</Notice>}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={saving} aria-busy={saving || undefined} className="h-[42px] flex-1 rounded-full text-sm font-bold">{saving ? "Criando…" : "Criar empresa"}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel} className="h-[42px] rounded-full px-4 text-sm font-bold">Cancelar</Button>
      </div>
    </form>
  );
}

export default function PlataformaEmpresasPage() {
  const [empresas, setEmpresas] = useState<Empresa[] | null>(null);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, cat] = await Promise.all([
        apiClient<unknown>("/api/platform/empresas"),
        apiClient<unknown>("/api/platform/permissoes"),
      ]);
      setEmpresas(empresaListSchema.parse(list).items);
      setCatalogo(catalogoSchema.parse(cat));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar as empresas."));
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const columns: Column<Empresa>[] = [
    { key: "nome", header: "Empresa", width: "minmax(0,1.4fr)", render: (e) => <strong className="break-words text-sm font-extrabold">{e.nome}</strong> },
    { key: "slug", header: "Identificador", width: "minmax(0,1fr)", render: (e) => <span className="text-slate-700">{e.slug}</span> },
    { key: "cnpj", header: "CNPJ", width: "minmax(0,1fr)", hideWhenPanel: true, render: (e) => <span className="text-slate-700">{e.cnpj || "–"}</span> },
    { key: "teto", header: "Permissões", width: "minmax(0,0.7fr)", render: (e) => <span className="text-slate-700">{e.permissoesTeto.length}</span> },
    { key: "status", header: "Situação", width: "minmax(0,0.7fr)", render: (e) => <ActiveChip active={e.isActive} feminine /> },
  ];

  return (
    <AppShell
      title="Empresas operadoras"
      subtitle="Cada empresa tem o próprio teto de permissões e o primeiro administrador, criado aqui."
      actions={<Button type="button" disabled={!catalogo} onClick={() => { setNotice(null); setPanel((n) => (n ?? 0) + 1); }} className="h-[42px] rounded-full px-5 text-sm font-bold"><Plus aria-hidden="true" /> Nova empresa</Button>}
    >
      {notice && <p role="status" className="text-xs font-bold text-green-800">{notice}</p>}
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
            <ListTable label="Empresas" rows={empresas} rowKey={(e) => e.id} columns={columns} panelOpen={panel !== null} dimmed={(e) => !e.isActive} />
          ) : null}
        </div>
        {panel !== null && catalogo && (
          <AsidePanel title="Nova empresa" subtitle="Empresa, primeiro administrador e teto de permissões." onClose={() => setPanel(null)} widthClass="lg:w-[440px]">
            <EmpresaForm key={panel} catalogo={catalogo} onCancel={() => setPanel(null)} onSaved={(e) => { setNotice(`Empresa ${e.nome} criada. O administrador entra com o identificador "${e.slug}" e troca a senha no primeiro acesso.`); setPanel(null); void load(); }} />
          </AsidePanel>
        )}
      </SplitLayout>
    </AppShell>
  );
}
