import React, { createContext, useContext, useEffect, useState } from "react";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import { DEFAULT_PUBLIC_PAGE, type PublicBookingPage } from "@/shared/captacaoPagina";

interface PublicPageState { page: PublicBookingPage; loaded: boolean }

const Ctx = createContext<PublicPageState>({ page: DEFAULT_PUBLIC_PAGE, loaded: true });

/** Configuração da página (aparência, regras e textos). Se não carregar, vale o padrão: a vitrine nunca fica sem funcionar por isso. */
export const PublicPageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PublicPageState>({ page: DEFAULT_PUBLIC_PAGE, loaded: false });
  useEffect(() => {
    let cancelled = false;
    captacaoPublicService.getPage()
      .then((page) => { if (!cancelled) setState({ page, loaded: true }); })
      .catch(() => { if (!cancelled) setState({ page: DEFAULT_PUBLIC_PAGE, loaded: true }); });
    return () => { cancelled = true; };
  }, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
};

/** Fora do provider devolve o padrão (testes e componentes isolados continuam funcionando). */
export const usePublicPage = (): PublicPageState => useContext(Ctx);
