const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    fullscreen: true,
    kiosk: true, // Modo Kiosk trava até sair com Alt+F4
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // URL Padrão: A porta 5173 é o ambiente de dev do Vite local.
  // Em produção, você pode alterar para o IP da sua rede (ex: http://192.168.0.100/totem)
  const url = process.env.TOTEM_URL || 'http://172.23.84.109:5173/totem-selection';
  
  mainWindow.loadURL(url);

  // Sistema de resiliência: se o Node/Vite cair, ele tenta reconectar até voltar a funcionar
  mainWindow.webContents.on('did-fail-load', () => {
    console.log("Aguardando servidor subir...");
    setTimeout(() => {
      mainWindow.loadURL(url);
    }, 5000);
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// A MÁGICA: Canal de comunicação (IPC) que escuta o Frontend
const fs = require('fs');

ipcMain.handle('print-ticket', async (event, html) => {
  console.log('[Print V6] Recebido comando de impressão...');
  
  const workerWindow = new BrowserWindow({
    show: false,
    width: 250, 
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  const base64Html = Buffer.from(html, 'utf-8').toString('base64');
  const dataUrl = `data:text/html;charset=utf-8;base64,${base64Html}`;
  workerWindow.loadURL(dataUrl);

  return new Promise((resolve) => {
    workerWindow.webContents.on('did-finish-load', () => {
      console.log('[Print V6] Conteúdo carregado em Base64...');
      
      setTimeout(() => {
        console.log('[Print V6] Disparando comando silent print (margin: none)...');
        
        workerWindow.webContents.print({
          silent: true,
          printBackground: true,
          margins: { marginType: 'none' } 
        });
        
        console.log('[Print V6] Comando enviado para o Spooler.');
        
        // Timeout crucial: aguarda o spooler do Windows ingerir o job antes de destruir o webContents
        setTimeout(() => {
          if (!workerWindow.isDestroyed()) {
            workerWindow.close();
          }
          resolve({ success: true });
        }, 1500);
      }, 500); // Mudado para 500ms a pedido do usuário
    });
  });
});

