import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// O Vite NAO carrega os arquivos .env em process.env dentro deste arquivo: lemos com loadEnv
// (variaveis exportadas no shell prevalecem sobre os arquivos .env).
const fileEnv = loadEnv(process.env.NODE_ENV === 'production' ? 'production' : 'development', process.cwd(), 'VITE_');
const envVar = (name: string): string | undefined => process.env[name] || fileEnv[name];

// Alvo do proxy de desenvolvimento (sobrescreva com VITE_DEV_API_TARGET, ex.: http://localhost:3001)
const DEV_API_TARGET = envVar('VITE_DEV_API_TARGET') || 'http://172.23.84.102:3001';
const DEV_WS_TARGET = DEV_API_TARGET.replace(/^http/, 'ws');
// Barramento de autenticação (mesmas rotas que o nginx repassa em produção: /auth, /apiauth, /permissionsLinksGroups).
// Passar pelo proxy deixa a chamada same-origin e evita CORS no dev (sobrescreva com VITE_DEV_AUTH_TARGET).
const DEV_AUTH_TARGET = envVar('VITE_DEV_AUTH_TARGET') ||'http://172.23.84.102:3008';

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_TARGET === 'electron' ? './' : '/', // ./ para Electron (file://), / para Web (Nginx)
  plugins: [react()],
  build: {
    outDir: process.env.VITE_TARGET === 'electron' ? 'dist/electron-renderer' : 'dist/renderer',
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true, // Permite acesso pela rede (importante para o Totem Electron)
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0',
    },
    // changeOrigin=false mantém o Host do browser (ex.: 172.23.84.102:5173): o backend compara
    // Origin x Host (CSRF/CORS/WS same-host) e rejeitaria se o proxy trocasse o Host pelo do alvo.
    proxy: {
      '/api': {
        target: DEV_API_TARGET,
        changeOrigin: false,
      },
      '/videos': {
        target: DEV_API_TARGET,
        changeOrigin: false,
      },
      '^/(auth|apiauth|permissionsLinksGroups)/': {
        target: DEV_AUTH_TARGET,
        changeOrigin: false,
      },
      '/ws': {
        target: DEV_WS_TARGET,
        ws: true,
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/ws/, '/ws'),
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, _res) => {
            console.warn('⚠️ [Vite Proxy] Conexão WS caiu (Backend offline?).', err.message);
          });
          proxy.on('proxyReqWs', (proxyReq, req, socket, _options, _head) => {
            socket.on('error', (error) => {
              console.warn('⚠️ [Vite Socket] Erro no socket cliente:', error.message);
            });
          });
        },
      },
    },
  },
});