import { useEffect, useState } from "react";
import { adminService, type Service, type Unit } from "@/services/adminService";
import { errorMessage } from "./captacaoLogic";

/** Unidades e serviços usados pelas telas da Captação (fora do /admin, que antes os repassava por props). */
export function useCaptacaoCatalog() {
  const [units, setUnits] = useState<Unit[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([adminService.getUnits(), adminService.getServices()])
      .then(([u, s]) => { if (!cancelled) { setUnits(u); setServices(s); } })
      .catch((e) => { if (!cancelled) setError(errorMessage(e, "Não foi possível carregar unidades e serviços.")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return { units, services, loading, error };
}
