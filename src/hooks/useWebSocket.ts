import { useEffect, useRef, useState } from 'react';

interface WebSocketMessage {
  type: string;
  [key: string]: unknown;
}

export function useWebSocket(onMessage?: (message: WebSocketMessage) => void) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isMountedRef = useRef(true); // Tracks if the hook is still mounted

  // Estabiliza o callback via ref: evita que o useEffect de reconexão
  // seja disparado toda vez que o componente pai re-renderiza e passa
  // uma nova referência de função (problema comum no React 19 Strict Mode).
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    isMountedRef.current = true;
    connectRef.current();

    return () => {
      isMountedRef.current = false;
      disconnectRef.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = () => {
    // Não conectar se o componente foi desmontado
    if (!isMountedRef.current) return;

    // Evitar conexão duplicada (já conectado ou conectando)
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Em desenvolvimento, conectamos diretamente ao backend na porta 3001
    // para evitar problemas com o proxy do Vite. Em produção, usamos o host atual.
    const isDev = import.meta.env.DEV;
    const wsUrl = isDev 
      ? `${protocol}//127.0.0.1:3001/ws` 
      : `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);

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

      ws.onerror = (error) => {
        console.error('❌ [WebSocket Error]:', error);
      };

      ws.onclose = (event) => {
        console.warn(`🔌 [WebSocket Close]: Code=${event.code}, Reason=${event.reason}, Clean=${event.wasClean}`);
        if (!isMountedRef.current) return; // Não reconectar se desmontado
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
  connectRef.current = connect;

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
  disconnectRef.current = disconnect;

  const send = (message: WebSocketMessage | Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  };

  return { isConnected, send };
}
