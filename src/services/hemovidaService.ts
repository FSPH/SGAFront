import { apiClient } from '@/lib/apiClient';
import type { HemovidaDoador } from '@/shared/hemovida';

const BASE = '/api/admin/captacao/hemovida/doadores';

export const hemovidaService = {
  getDonors: (force = false): Promise<HemovidaDoador[]> =>
    apiClient(`${BASE}${force ? '?atualizar=1' : ''}`),

  updatePhone: (registro: string, numero: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'PUT', body: JSON.stringify({ numero }) }),

  deletePhone: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/telefone`, { method: 'DELETE' }),

  markContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'POST', body: JSON.stringify({}) }),

  unmarkContacted: (registro: string): Promise<unknown> =>
    apiClient(`${BASE}/${registro}/contato`, { method: 'DELETE' }),
};
