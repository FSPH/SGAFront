export function Footer() {
  return (
    <footer className="bg-slate-900 text-white py-12">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="text-center md:text-left">
            <h3 className="text-2xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
              SGA
            </h3>
            <p className="text-slate-400">Sistema de Gestão de Atendimento</p>
          </div>
          
          <div className="text-center">
            {/* Global copyright agora lida com o texto */}
          </div>

          <div className="flex gap-6">
            {/* Social or Links placeholder */}
          </div>
        </div>
      </div>
    </footer>
  );
}
