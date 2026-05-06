import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ArrowRight, Zap } from 'lucide-react';

export function CTASection() {
  return (
    <div className="bg-gradient-to-r from-blue-600 to-purple-600 py-24">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2 className="text-4xl sm:text-5xl font-black text-white mb-6">
          Pronto para começar?
        </h2>
        <p className="text-2xl text-white/90 mb-12 max-w-2xl mx-auto">
          Acesse o painel administrativo e configure seu sistema de atendimento agora mesmo em poucos minutos.
        </p>
        <div className="flex flex-col sm:flex-row gap-6 justify-center">
          <Link to="/admin">
            <Button size="lg" className="h-16 px-10 text-xl bg-white text-blue-600 hover:bg-slate-50 shadow-2xl transition-all hover:scale-105 active:scale-95">
              Acessar Sistema
              <ArrowRight className="ml-3 w-6 h-6" />
            </Button>
          </Link>
          <Link to="/quick-access">
            <Button size="lg" variant="outline" className="h-16 px-10 text-xl border-2 border-white text-white hover:bg-white/10 transition-all hover:scale-105 active:scale-95">
              <Zap className="mr-3 w-6 h-6" />
              Acesso Rápido
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
