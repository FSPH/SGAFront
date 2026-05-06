import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Monitor,
  MonitorSmartphone,
  Settings,
  UserCircle,
  Workflow,
  Smartphone
} from 'lucide-react';

export function ToolsSection() {
  const tools = [
    {
      icon: MonitorSmartphone,
      title: 'Totems de Autoatendimento',
      description: 'Sistema de geração de senhas com interface touchscreen intuitiva. Cada unidade possui totems personalizados com QR Code para acompanhamento em tempo real.',
      gradient: 'from-green-600 to-blue-600',
    },
    {
      icon: Monitor,
      title: 'Painéis Digitais',
      description: 'Exibição de chamadas em tempo real com alertas sonoros, mídia e entretenimento. Totalmente configurável para cada unidade e serviço.',
      gradient: 'from-emerald-600 to-teal-500',
    },
    {
      icon: UserCircle,
      title: 'Dashboard do Operador',
      description: 'Interface completa para chamada e gerenciamento de senhas, com métricas em tempo real, controle de pausas e histórico de atendimentos.',
      gradient: 'from-violet-600 to-purple-500',
    },
    {
      icon: Settings,
      title: 'Painel Administrativo',
      description: 'Gestão completa de unidades, serviços, salas, prioridades e configurações. Relatórios e estatísticas detalhadas para tomada de decisão.',
      gradient: 'from-amber-600 to-orange-500',
    },
    {
      icon: Workflow,
      title: 'Fluxos de Trabalho',
      description: 'Configure fluxos personalizados com múltiplas etapas de atendimento, transferências entre salas e serviços, e SLAs configuráveis.',
      gradient: 'from-pink-600 to-rose-500',
    },
    {
      icon: Smartphone,
      title: 'Acompanhamento Mobile',
      description: 'QR Code gerado no totem permite que usuários acompanhem sua posição na fila em tempo real através de qualquer dispositivo.',
      gradient: 'from-cyan-600 to-blue-500',
    },
  ];

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-20 bg-white/50">
      <div className="text-center mb-16">
        <Badge className="mb-4 bg-blue-100 text-blue-700 hover:bg-blue-200 px-4 py-1.5 text-sm font-semibold border-none">
          Ferramentas do Sistema
        </Badge>
        <h2 className="text-4xl sm:text-5xl font-black text-slate-900 mb-4">
          Tudo que você precisa
        </h2>
        <p className="text-xl text-slate-600 max-w-2xl mx-auto">
          Conheça todas as ferramentas disponíveis no SGA
        </p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
        {tools.map((tool, index) => {
          const Icon = tool.icon;
          return (
            <Card key={index} className="border-2 border-slate-100 hover:border-blue-200 hover:shadow-2xl transition-all duration-300 group">
              <CardHeader className={`bg-gradient-to-r ${tool.gradient} text-white py-8 px-6 rounded-t-xl overflow-hidden relative`}>
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform">
                  <Icon size={120} strokeWidth={1} />
                </div>
                <div className="bg-white/20 w-16 h-16 rounded-2xl flex items-center justify-center mb-4 backdrop-blur-md relative z-10">
                  <Icon className="w-8 h-8 text-white" />
                </div>
                <CardTitle className="text-2xl font-bold relative z-10">{tool.title}</CardTitle>
              </CardHeader>
              <CardContent className="p-6">
                <p className="text-slate-600 leading-relaxed text-lg">{tool.description}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
