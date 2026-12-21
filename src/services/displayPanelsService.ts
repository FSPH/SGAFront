import { apiClient } from "@/lib/apiClient";
import { resolveEmpresaSlug } from "@/lib/empresa";

export interface DisplayPanel {
  id: number;
  name: string;
  service_id: number | null;
  service_name: string | null;
  logo_url: string | null;
  media_type: string;
  media_url: string;
  services?: { id: number; name: string }[];
  rooms?: { id: number; name: string }[];
}

/**
 * Esta tela é PÚBLICA (TV/APK, sem login). A lista completa (serviços e salas) é do admin e exige sessão; sem sessão
 * (401/403) cai na lista pública da empresa (`?empresa=<slug>`), que traz só id, nome e tipo de mídia.
 */
export async function loadDisplayPanels(): Promise<DisplayPanel[]> {
  try {
    const data = await apiClient<DisplayPanel[]>("/api/admin/display-panels", { skipAuthRedirect: true });
    if (Array.isArray(data)) return data;
  } catch {
    /* sem sessão: usa a lista pública abaixo */
  }
  const empresa = encodeURIComponent(resolveEmpresaSlug());
  const data = await apiClient<DisplayPanel[]>(`/api/display/panels?empresa=${empresa}`, { skipAuthRedirect: true });
  return Array.isArray(data) ? data : [];
}
