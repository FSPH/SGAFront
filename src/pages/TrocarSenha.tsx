import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import { AuthLayout, FormError } from "@/components/layout/AuthLayout";
import { Field } from "@/components/admin/crud/fields";
import { inputCls } from "@/components/admin/crud/fieldClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/apiClient";
import { isLocalAuth } from "@/lib/authMode";
import { PASSWORD_MIN, trocarSenhaSchema } from "@/shared/auth";
import { changePassword, homePathForMe, logoutLocal, readLocalSession } from "@/utils/localSession";

/** /trocar-senha: troca obrigatória no primeiro acesso (must_change_password). Política: mínimo de 10 caracteres. */
export default function TrocarSenhaPage() {
  const navigate = useNavigate();
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isLocalAuth()) return <Navigate to="/" replace />;
  const session = readLocalSession();
  if (!session) return <Navigate to="/login" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const parsed = trocarSenhaSchema.safeParse({ senhaAtual, novaSenha, confirmar });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) if (!found[String(i.path[0])]) found[String(i.path[0])] = i.message;
    setErrors(found);
    setFormError(null);
    if (!parsed.success) {
      const first = ["senhaAtual", "novaSenha", "confirmar"].find((k) => found[k]);
      document.getElementById(`trocar-${first}`)?.focus();
      return;
    }
    setLoading(true);
    try {
      const me = await changePassword({ senhaAtual, novaSenha });
      navigate(homePathForMe(me), { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError && err.status === 422 ? err.message
        : err instanceof ApiError && err.status === 429 ? "Muitas tentativas. Aguarde alguns minutos e tente novamente."
        : "Não foi possível trocar a senha. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={session.user.mustChangePassword ? "Defina uma nova senha" : "Trocar senha"}
      subtitle={session.user.mustChangePassword ? "Por segurança, troque a senha provisória antes de continuar." : undefined}
    >
      <form onSubmit={(e) => void submit(e)} noValidate aria-label="Trocar senha" className="flex flex-col gap-4">
        <Field id="trocar-senhaAtual" label="Senha atual" error={errors.senhaAtual}>
          {(aria) => <Input {...aria} type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} autoComplete="current-password" autoFocus className={inputCls} />}
        </Field>
        <Field id="trocar-novaSenha" label="Nova senha" error={errors.novaSenha} hint={`Mínimo de ${PASSWORD_MIN} caracteres.`}>
          {(aria) => <Input {...aria} type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} autoComplete="new-password" className={inputCls} />}
        </Field>
        <Field id="trocar-confirmar" label="Confirmar nova senha" error={errors.confirmar}>
          {(aria) => <Input {...aria} type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} autoComplete="new-password" className={inputCls} />}
        </Field>
        <FormError message={formError} />
        <Button type="submit" disabled={loading} aria-busy={loading || undefined} className="h-11 rounded-full text-sm font-bold">
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {loading ? "Salvando…" : "Trocar senha"}
        </Button>
      </form>
      <p className="mt-5 text-center text-[13px]">
        <button type="button" onClick={() => void logoutLocal()} className="font-bold text-primary hover:underline">Sair</button>
      </p>
    </AuthLayout>
  );
}
