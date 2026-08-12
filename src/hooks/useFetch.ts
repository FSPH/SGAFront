import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';

/**
 * Hook customizado para requisições HTTP (fetch) com controle de aborto,
 * tratamento de estado de loading/erro e proteção contra fugas de memória (Strict Mode).
 * 
 * @param url Endereço URL da requisição
 * @param options Configurações adicionais do Request (método, headers, body, etc.)
 */
export function useFetch<T = unknown>(url: string, options?: RequestInit) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  // Estabiliza o options para evitar loops infinitos se passado como objeto literal no componente
  const optionsRef = useRef(options);
  useLayoutEffect(() => {
    optionsRef.current = options;
  });

  // Rastreia se o componente está montado
  const isMounted = useRef(true);

  const fetchData = useCallback(async (abortSignal?: AbortSignal) => {
    if (isMounted.current) {
      setLoading(true);
      setError(null);
    }

    try {
      const response = await fetch(url, {
        ...optionsRef.current,
        signal: abortSignal,
      });

      if (!response.ok) {
        throw new Error(`Erro: ${response.status} - ${response.statusText}`);
      }

      const result = (await response.json()) as T;

      if (isMounted.current && (!abortSignal || !abortSignal.aborted)) {
        setData(result);
      }
    } catch (err: unknown) {
      if (isMounted.current && (!abortSignal || !abortSignal.aborted)) {
        if (err instanceof Error) {
          // Ignora erros gerados pelo abortamento voluntário do controller
          if (err.name === 'AbortError') return;
          setError(err);
        } else {
          setError(new Error('Ocorreu um erro desconhecido na requisição.'));
        }
      }
    } finally {
      if (isMounted.current && (!abortSignal || !abortSignal.aborted)) {
        setLoading(false);
      }
    }
  }, [url]);

  useEffect(() => {
    isMounted.current = true;
    const controller = new AbortController();
    fetchData(controller.signal);

    return () => {
      isMounted.current = false;
      controller.abort();
    };
  }, [fetchData]);

  // Função para forçar a atualização manual dos dados
  const refetch = useCallback(() => {
    const controller = new AbortController();
    fetchData(controller.signal);
  }, [fetchData]);

  return { data, loading, error, refetch };
}
