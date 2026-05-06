import { Badge } from '@/components/ui/badge';
import { CheckCircle2 } from 'lucide-react';

export function AboutSection() {
  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-24">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-16">
          <Badge className="mb-4 bg-purple-100 text-purple-700 hover:bg-purple-200 px-4 py-1.5 text-sm font-semibold border-none">
            Sobre o Sistema
          </Badge>
          <h2 className="text-4xl sm:text-5xl font-black text-slate-900 mb-6">
            O que é o SGA?
          </h2>
        </div>

        <div className="bg-white rounded-[2rem] shadow-2xl border border-slate-100 p-8 sm:p-14 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-2 h-full bg-gradient-to-b from-blue-600 to-purple-600" />
          
          <p className="text-xl text-slate-700 leading-relaxed mb-10">
            O <strong className="text-blue-600 font-extrabold">SGA (Sistema de Gestão de Atendimento)</strong> é uma solução completa
            e moderna para gerenciamento de filas e atendimento ao público. Desenvolvido com as mais recentes
            tecnologias web, o sistema oferece uma experiência fluida tanto para gestores quanto para usuários finais.
          </p>

          <div className="grid sm:grid-cols-2 gap-8 mb-10">
            <div className="flex gap-4 items-start">
              <div className="bg-green-100 p-2 rounded-lg">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-lg mb-1">Totems de Autoatendimento</h4>
                <p className="text-slate-600">Geração de senhas com QR Code para acompanhamento em tempo real</p>
              </div>
            </div>
            <div className="flex gap-4 items-start">
              <div className="bg-green-100 p-2 rounded-lg">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-lg mb-1">Painéis Digitais</h4>
                <p className="text-slate-600">Exibição de chamadas em tempo real com suporte a mídia e alertas</p>
              </div>
            </div>
            <div className="flex gap-4 items-start">
              <div className="bg-green-100 p-2 rounded-lg">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-lg mb-1">Dashboard Completo</h4>
                <p className="text-slate-600">Métricas, relatórios e controle total para operadores e gestores</p>
              </div>
            </div>
            <div className="flex gap-4 items-start">
              <div className="bg-green-100 p-2 rounded-lg">
                <CheckCircle2 className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-lg mb-1">Multi-unidade</h4>
                <p className="text-slate-600">Gerencie várias unidades e serviços em um único sistema centralizado</p>
              </div>
            </div>
          </div>

          <p className="text-xl text-slate-700 leading-relaxed">
            Com comunicação em tempo real via WebSocket, sistema de prioridades conforme legislação brasileira
            e interface moderna e intuitiva, o SGA é a escolha ideal para hospitais, clínicas, bancos,
            órgãos públicos e qualquer instituição que busca otimizar seu atendimento ao público.
          </p>
        </div>
      </div>
    </div>
  );
}
