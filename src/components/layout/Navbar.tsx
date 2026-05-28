import { Link, useLocation } from "react-router";
import { Home, LayoutDashboard, UserCircle, Menu, X, Zap } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { to: "/", label: "Início", icon: Home },
    { to: "/quick-access", label: "Acesso Rápido", icon: Zap },
    { to: "/admin", label: "Administração", icon: LayoutDashboard },
    { to: "/operator", label: "Operador", icon: UserCircle },
  ];

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-50 hidden h-screen w-64 flex-col bg-white/70 backdrop-blur-md border-r border-slate-200/50 shadow-[4px_0_24px_rgba(0,0,0,0.02)] md:flex">
        <div className="flex h-24 items-center px-8 border-b border-slate-200/50 bg-gradient-to-b from-blue-50/50 to-transparent">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md">
              <span className="text-xl font-black text-white">S</span>
            </div>
            <span className="text-2xl font-black bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              SGA
            </span>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-8 custom-scrollbar">
          <div className="space-y-2">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-300",
                    active
                      ? "bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20"
                      : "text-slate-600 hover:bg-slate-100/60 hover:text-blue-600",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-transform duration-300",
                      active ? "scale-110" : "group-hover:scale-110",
                    )}
                  />
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-200/50 px-4 py-4 text-[10px] text-slate-400 font-bold uppercase tracking-widest text-center bg-slate-50/30">
          v2.0 • 2026
        </div>
      </aside>

      {/* Mobile Header */}
      <nav className="fixed top-0 z-50 flex w-full h-16 items-center justify-between bg-white/70 backdrop-blur-md border-b border-slate-200/50 px-4 sm:px-6 md:hidden shadow-sm">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md">
            <span className="text-sm font-bold text-white">S</span>
          </div>
          <span className="text-lg font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            SGA
          </span>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </Button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="fixed inset-y-0 left-0 w-[280px] max-w-[80vw] bg-white/80 backdrop-blur-md shadow-2xl flex flex-col border-r border-slate-200/50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center px-6 border-b border-slate-200/50 bg-gradient-to-b from-blue-50/50 to-transparent">
              <span className="text-lg font-bold text-slate-800">Menu</span>
            </div>
            <div className="flex flex-col gap-2 p-4 flex-1">
              {navLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.to);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all",
                      active
                        ? "bg-blue-50 text-blue-600 font-semibold"
                        : "text-slate-600 hover:bg-slate-50/60",
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
