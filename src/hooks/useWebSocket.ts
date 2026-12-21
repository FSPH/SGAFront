import { useEffect, useRef, useState, useLayoutEffect } from 'react';

interface WebSocketMessage {
  type: string;
  [key: string]: unknown;
}

/** Recurso que identifica a empresa quando NÃO há login (painel, totem, acompanhamento): o back exige um deles no handshake. */
export interface WebSocketResource {
  panelId?: number | string | null;
  totemId?: number | string | null;
  ticketId?: number | string | null;
  unitId?: number | string | null;
}

interface UseWebSocketOptions {
  userId?: number | string | null;
  resource?: WebSocketResource;
}

const RESOURCE_PARAMS = ['panelId', 'totemId', 'ticketId', 'unitId'] as const;

/** Querystring do handshake: user_id (sessão) e/ou o recurso público; vazia => ''. */
export function wsQuery(userId: string | null, resource?: WebSocketResource): string {
  const params = new URLSearchParams();
  if (userId) params.set('user_id', userId);
  for (const key of RESOURCE_PARAMS) {
    const v = resource?.[key];
    if (v !== null && v !== undefined && String(v).trim() !== '') params.set(key, String(v).trim());
  }
  const q = params.toString();
  return q ? `?${q}` : '';
}

export function useWebSocket(
  onMessage?: (message: WebSocketMessage) => void,
  options: UseWebSocketOptions = {}
) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isMountedRef = useRef(true); // Tracks if the hook is still mounted

  // Estabiliza o callback via ref: evita que o useEffect de reconexão
  // seja disparado toda vez que o componente pai re-renderiza e passa
  // uma nova referência de função (problema comum no React 19 Strict Mode).
  const onMessageRef = useRef(onMessage);
  useLayoutEffect(() => {
    onMessageRef.current = onMessage;
  });

  const normalizedUserId =
    options.userId === null || options.userId === undefined || options.userId === ''
      ? null
      : String(options.userId);

  const query = wsQuery(normalizedUserId, options.resource);

  // Reconecta quando o usuário muda (ex.: perfil carregado depois da montagem),
  // para que o servidor saiba qual operador está nesta conexão.
  useEffect(() => {
    isMountedRef.current = true;
    connectRef.current();

    return () => {
      isMountedRef.current = false;
      disconnectRef.current();
    };

  }, [query]);

  const connect = () => {
    // Não conectar se o componente foi desmontado
    if (!isMountedRef.current) return;

    // Evitar conexão duplicada (já conectado ou conectando)
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Usamos o host atual. Em desenvolvimento, o Vite proxy (vite.config.ts)
    // redireciona a rota /ws para o backend na porta 3001.
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    const urlWithParams = `${wsUrl}${query}`;

    try {
      const ws = new WebSocket(urlWithParams);

      ws.onopen = () => {
        if (!isMountedRef.current) { ws.close(); return; }
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as WebSocketMessage;
          if (onMessageRef.current) {
            onMessageRef.current(message);
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onerror = () => {
        // Erros de conexão (ex: ECONNABORTED) são tratados e reconectados silenciosamente
        // pelo onclose abaixo. Removido o console.error para evitar spam na tela.
      };

      ws.onclose = (event) => {
        console.warn(`🔌 [WebSocket Close]: Code=${event.code}, Reason=${event.reason}, Clean=${event.wasClean}`);
        if (!isMountedRef.current) return; // Não reconectar se desmontado
        if (wsRef.current !== ws) return; // Socket antigo (já substituído): não mexer no atual
        setIsConnected(false);
        wsRef.current = null;

        // Reconectar com backoff fixo de 3 segundos
        reconnectTimeoutRef.current = setTimeout(() => {
          connectRef.current();
        }, 3000);
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Error creating WebSocket:', error);
      if (isMountedRef.current) {
        reconnectTimeoutRef.current = setTimeout(() => {
          connectRef.current();
        }, 3000);
      }
    }
  };

  // Usar ref para evitar stale closure no reconnect timeout
  const connectRef = useRef(connect);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    connectRef.current = connect;
  });

  const disconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = undefined;
    }

    if (wsRef.current) {
      // Só fechar se não estiver já fechando/fechado (evita erro no StrictMode)
      if (wsRef.current.readyState < WebSocket.CLOSING) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }

    setIsConnected(false);
  };

  const disconnectRef = useRef(disconnect);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    disconnectRef.current = disconnect;
  });

  const send = (message: WebSocketMessage | any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  };

  return { isConnected, send };
}
