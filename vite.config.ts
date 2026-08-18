import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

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
    proxy: {
      '/api': {
        target: 'http://172.23.84.175:3001',
        changeOrigin: true,
      },
      '/videos': {
        target: 'http://172.23.84.175:3001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://172.23.84.175:3001',
        ws: true,
        changeOrigin: true,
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