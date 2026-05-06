import { Link } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MonitorSmartphone, Monitor, ArrowRight, Zap } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';

export default function QuickAccess() {
    const quickLinks = [
        {
            icon: MonitorSmartphone,
            title: 'Gerenciar Totems',
            description: 'Acesse os totems de cada unidade e copie seus links exclusivos',
            to: '/admin/totems',
            gradient: 'from-green-600 to-blue-600',
            iconBg: 'bg-green-500/10',
        },
        {
            icon: Monitor,
            title: 'Painel Digital',
            description: 'Exibição de chamadas em tempo real com mídia e entretenimento',
            to: '/display',
            gradient: 'from-emerald-600 to-teal-500',
            iconBg: 'bg-emerald-500/10',
        },
    ];

    return (
        <div className="md:pl-64 pt-16 md:pt-0">
            <Navbar />
            <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-blue-50">
                <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16">
                    {/* Header */}
                    <div className="text-center mb-12">
                        <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-full px-4 py-2 mb-6">
                            <Zap className="w-4 h-4 text-blue-600" />
                            <span className="text-sm font-semibold text-blue-700">Acesso Rápido</span>
                        </div>
                        <h1 className="text-4xl sm:text-5xl font-black text-slate-900 mb-4">
                            Links de Acesso Direto
                        </h1>
                        <p className="text-xl text-slate-600 max-w-2xl mx-auto">
                            Acesse rapidamente as principais ferramentas do sistema
                        </p>
                    </div>

                    {/* Quick Access Cards */}
                    <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
                        {quickLinks.map((link, index) => {
                            const Icon = link.icon;
                            return (
                                <Link key={index} to={link.to} className="group">
                                    <Card className="h-full border-2 border-slate-200 hover:border-blue-400 hover:shadow-2xl transition-all duration-300 overflow-hidden">
                                        <CardHeader className={`bg-gradient-to-r ${link.gradient} text-white py-12 px-8`}>
                                            <div className="flex items-start justify-between mb-6">
                                                <div className={`${link.iconBg} p-5 rounded-2xl backdrop-blur-sm bg-white/20`}>
                                                    <Icon className="w-10 h-10 text-white" />
                                                </div>
                                                <ArrowRight className="w-7 h-7 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                            </div>
                                            <CardTitle className="text-3xl font-bold mb-3">{link.title}</CardTitle>
                                            <CardDescription className="text-white/90 text-lg leading-relaxed">
                                                {link.description}
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="p-8">
                                            <Button
                                                className="w-full h-14 text-lg font-semibold group-hover:bg-blue-600 transition-colors"
                                            >
                                                Acessar agora
                                                <ArrowRight className="ml-2 w-5 h-5" />
                                            </Button>
                                        </CardContent>
                                    </Card>
                                </Link>
                            );
                        })}
                    </div>

                    {/* Info Section */}
                    <div className="mt-16 max-w-3xl mx-auto">
                        <Card className="border-2 border-blue-200 bg-blue-50/50">
                            <CardContent className="p-8">
                                <h3 className="text-xl font-bold text-slate-900 mb-4">💡 Dica</h3>
                                <p className="text-slate-700 leading-relaxed">
                                    Esta página oferece acesso direto às ferramentas mais utilizadas do sistema.
                                    Você pode adicionar esta página aos seus favoritos para acessar rapidamente
                                    os totems e painéis digitais sem precisar navegar pelo menu administrativo.
                                </p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    );
}
