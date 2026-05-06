import { Badge } from '@/components/ui/badge';
import { Zap, Shield, Clock, BarChart3 } from 'lucide-react';

export function BenefitsSection() {
  const benefits = [
    {
      icon: Zap,
      title: 'Atendimento Ágil',
      description: 'Triagem inteligente por serviço e prioridade para otimizar o fluxo'
    },
    {
      icon: Shield,
      title: 'Sistema de Prioridades',
      description: 'Conforme legislação brasileira para idosos, gestantes e PCD'
    },
    {
      icon: Clock,
      title: 'Tempo Real',
      description: 'Comunicação instantânea via WebSocket para atualizações imediatas'
    },
    {
      icon: BarChart3,
      title: 'Métricas e Relatórios',
      description: 'Acompanhe o desempenho com dashboards e estatísticas detalhadas'
    },
  ];

  return (
    <div className="bg-gradient-to-br from-slate-900 via-blue-900 to-purple-900 text-white py-24">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <Badge className="mb-4 bg-white/20 text-white hover:bg-white/30 px-4 py-1.5 text-sm font-semibold backdrop-blur-md border-none">
            Benefícios
          </Badge>
          <h2 className="text-4xl sm:text-5xl font-black mb-4">
            Por que escolher o SGA?
          </h2>
          <p className="text-xl text-white/80 max-w-2xl mx-auto">
            Tecnologia de ponta para transformar a experiência de atendimento
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 max-w-6xl mx-auto">
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <div key={index} className="bg-white/5 backdrop-blur-sm rounded-3xl p-8 border border-white/10 hover:bg-white/10 transition-all group duration-300">
                <div className="bg-white/20 w-16 h-16 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Icon className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-2xl font-bold mb-3">{benefit.title}</h3>
                <p className="text-white/70 leading-relaxed text-lg">{benefit.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
