import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthLayout, FormError } from "@/components/layout/AuthLayout";
import { Field } from "@/components/admin/crud/fields";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isLocalAuth } from "@/lib/authMode";
import { loginErrorMessage, loginSchema } from "@/shared/auth";
import { hasLocalRoutePermission } from "@/utils/localPermissions";
import { homePathForMe, loginLocal } from "@/utils/localSession";

/** /login (modo local): empresa (slug; vazio = padrao) + e-mail + senha. `?plataforma=1` = super-admin (rota de plataforma). */
export default function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const plataforma = params.get("plataforma") === "1";
  const expirou = params.get("expirou") === "1";
  const [slug, setSlug] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isLocalAuth()) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const parsed = loginSchema.safeParse({ slug: plataforma ? undefined : slug, email, senha });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) if (!found[String(i.path[0])]) found[String(i.path[0])] = i.message;
    setErrors(found);
    setFormError(null);
    if (!parsed.success) {
      const first = ["slug", "email", "senha"].find((k) => found[k]);
      document.getElementById(`login-${first}`)?.focus();
      return;
    }
    setLoading(true);
    try {
      const me = await loginLocal(parsed.data, plataforma);
      const from = (location.state as { from?: string } | null)?.from;
      const target = from && !me.usuario.mustChangePassword && hasLocalRoutePermission(from, me.permissoes) ? from : homePathForMe(me);
      navigate(target, { replace: true });
    } catch (err) {
      setFormError(loginErrorMessage(err));
      setSenha("");
      requestAnimationFrame(() => document.getElementById("login-senha")?.focus());
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={plataforma ? "Acesso da plataforma" : "Entrar no SGA"}
      subtitle={plataforma ? "Área exclusiva do administrador da plataforma." : "Use a conta da sua empresa."}
    >
      <form onSubmit={(e) => void submit(e)} noValidate aria-label={plataforma ? "Acesso da plataforma" : "Entrar"} className="flex flex-col gap-4">
        {expirou && !formError && <p role="status" className="rounded-lg bg-[#EAF1FF] px-3 py-2 text-[13px] font-semibold text-[#1E3A8A]">Sua sessão expirou. Entre novamente.</p>}
        {!plataforma && (
          <Field id="login-slug" label="Empresa" error={errors.slug} hint="Identificador da empresa. Deixe em branco para a empresa padrão.">
            {(aria) => <Input {...aria} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="padrao" autoComplete="organization" autoCapitalize="none" spellCheck={false} className={inputCls} />}
          </Field>
        )}
        <Field id="login-email" label="E-mail" error={errors.email}>
          {(aria) => <Input {...aria} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus className={inputCls} />}
        </Field>
        <Field id="login-senha" label="Senha" error={errors.senha}>
          {(aria) => (
            <div className="relative">
              <Input {...aria} type={showPassword ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" className={`${inputCls} pr-11`} />
              <button
                type="button" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-1 top-0 flex size-10 items-center justify-center rounded-[10px] text-slate-600 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
              </button>
            </div>
          )}
        </Field>
        <FormError message={formError} />
        <Button type="submit" disabled={loading} aria-busy={loading || undefined} className="h-11 rounded-full text-sm font-bold">
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {loading ? "Entrando…" : "Entrar"}
        </Button>
      </form>
      <p className="mt-5 text-center text-[13px]">
        {plataforma
          ? <Link to="/login" className="font-bold text-primary hover:underline">Voltar ao acesso da empresa</Link>
          : <Link to="/login?plataforma=1" className="font-bold text-primary hover:underline">Acesso da plataforma</Link>}
      </p>
    </AuthLayout>
  );
}
