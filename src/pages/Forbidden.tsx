import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.12),_transparent_45%),linear-gradient(180deg,_#f8fafc_0%,_#ffffff_100%)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white/90 p-8 shadow-2xl shadow-slate-200/60 backdrop-blur">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-red-600 ring-8 ring-red-100">
          <ShieldAlert className="h-10 w-10" />
        </div>

        <div className="text-center">
          <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-4 py-1 text-sm font-semibold text-red-700">
            Acesso negado
          </span>
          <h1 className="mt-6 text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
            Você não tem autorização para acessar esta página
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg leading-relaxed text-slate-600">
            A rota solicitada está disponível apenas para perfis com permissão específica. Se isso parecer um erro,
            fale com o administrador do sistema.
          </p>

          <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
            <Link to="/">
              <Button size="lg" className="h-14 px-8 bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-500/20 hover:from-blue-700 hover:to-purple-700">
                <Home className="mr-2 h-5 w-5" />
                Ir para início
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex h-14 items-center justify-center rounded-xl border border-slate-300 bg-white px-8 text-base font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="mr-2 h-5 w-5" />
              Voltar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}