import { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { AuthLayout, FormError } from "@/components/layout/AuthLayout";
import { Field } from "@/components/admin/crud/fields";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isLocalAuth } from "@/lib/authMode";
import { loginErrorMessage, loginSchema } from "@/shared/auth";
import { hasLocalRoutePermission } from "@/utils/localPermissions";
import { homePathForMe, loginLocal } from "@/utils/localSession";

const fieldCls = `${inputCls} h-11`;

/** /login (modo local): só e-mail + senha; o back reconhece a empresa (ou o super-admin) pelo e-mail. */
export default function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const expirou = params.get("expirou") === "1";
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  if (!isLocalAuth()) return <Navigate to="/" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    const parsed = loginSchema.safeParse({ email, senha });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) if (!found[String(i.path[0])]) found[String(i.path[0])] = i.message;
    setErrors(found);
    setFormError(null);
    if (!parsed.success) {
      const first = ["email", "senha"].find((k) => found[k]);
      document.getElementById(`login-${first}`)?.focus();
      return;
    }
    submitting.current = true;
    setLoading(true);
    try {
      const me = await loginLocal(parsed.data);
      const from = (location.state as { from?: string } | null)?.from;
      const target = from && !me.usuario.mustChangePassword && hasLocalRoutePermission(from, me.permissoes) ? from : homePathForMe(me);
      navigate(target, { replace: true });
    } catch (err) {
      setFormError(loginErrorMessage(err));
      setSenha("");
      requestAnimationFrame(() => document.getElementById("login-senha")?.focus());
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Bem-vindo de volta." subtitle="Informe suas credenciais para acessar o sistema.">
      <form onSubmit={(e) => void submit(e)} noValidate aria-label="Entrar" className="flex flex-col gap-5">
        {expirou && !formError && <p role="status" className="rounded-lg bg-secondary px-3 py-2 text-[13px] font-semibold text-secondary-foreground">Sua sessão expirou. Entre novamente.</p>}
        <Field id="login-email" label="E-mail" error={errors.email}>
          {(aria) => <Input {...aria} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Digite seu e-mail" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus className={fieldCls} />}
        </Field>
        <Field id="login-senha" label="Senha" error={errors.senha}>
          {(aria) => (
            <div className="relative">
              <Input {...aria} type={showPassword ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Digite sua senha" autoComplete="current-password" className={`${fieldCls} pr-11`} />
              <button
                type="button" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-0.5 top-0 flex size-11 items-center justify-center rounded-[10px] text-slate-600 hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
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
      <div className="mt-6 flex flex-col gap-2 text-[13px] font-medium text-slate-600">
        <p>Esqueceu a senha? Peça ao administrador da sua empresa para redefini-la.</p>
        <p>Precisa de ajuda? Entre em contato com o suporte.</p>
      </div>
      <p className="mt-6 flex items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-xs font-medium text-slate-600">
        <ShieldCheck className="mt-px size-4 flex-none text-primary" aria-hidden="true" />
        Ambiente de acesso restrito. Não compartilhe suas credenciais.
      </p>
    </AuthLayout>
  );
}
