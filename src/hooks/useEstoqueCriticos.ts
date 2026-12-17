import { useState, useEffect } from 'react'
import { estoqueService } from '@/services/estoqueService'
import type { EstoqueCriticosResult } from '@/services/estoqueService'
import { hasRoutePermission } from '@/utils/routePermissions'
import { CAPTACAO_MANAGEMENT_PATH } from '@/utils/routePermissions'

const POLL_MS = 5 * 60_000 // acompanha o intervalo do job no backend

const EMPTY: EstoqueCriticosResult = { count: 0, itens: [] }

/** Polling leve dos tipos sanguíneos críticos/emergência. Usado pelo badge do nav e banner da página. */
export function useEstoqueCriticos() {
  const [data, setData] = useState<EstoqueCriticosResult>(EMPTY)

  useEffect(() => {
    if (!hasRoutePermission(CAPTACAO_MANAGEMENT_PATH)) return

    let cancelled = false

    const fetch = () =>
      estoqueService.getCriticos()
        .then((r) => { if (!cancelled) setData(r) })
        .catch(() => {/* silencioso — badge some se offline */})

    void fetch()
    const id = setInterval(fetch, POLL_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [])

  return data
}
