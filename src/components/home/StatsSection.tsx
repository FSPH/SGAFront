export function StatsSection() {
  const stats = [
    { value: '100%', label: 'Digital' },
    { value: '24/7', label: 'Disponível' },
    { value: 'Real-time', label: 'Atualização' },
    { value: 'Multi-unidade', label: 'Suporte' },
  ];

  return (
    <div className="relative -mt-16 sm:-mt-24 mb-16">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-4xl mx-auto">
          {stats.map((stat, index) => (
            <div key={index} className="bg-white/80 backdrop-blur-md rounded-2xl p-6 border border-slate-200 shadow-xl hover:shadow-2xl transition-shadow duration-300">
              <div className="text-3xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-1">
                {stat.value}
              </div>
              <div className="text-sm text-slate-600 font-medium">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
