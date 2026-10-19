const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

let mainWindow;

// ─────────────────────────────────────────────────────────────────
// URL da aplicação
// ─────────────────────────────────────────────────────────────────
function getAppUrl() {
  if (process.env.TOTEM_URL) {
    return process.env.TOTEM_URL;
  }
  // Se for build empacotado e existir o index.html local
  const localFile = path.join(__dirname, '../dist/electron-renderer/index.html');
  if (app.isPackaged && fs.existsSync(localFile)) {
    return `file://${localFile}#/totem`;
  }
  return 'http://172.23.84.102:5173/totem';
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    fullscreen: true,
    kiosk: true, // Modo Kiosk: trava a janela até Alt+F4
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const url = getAppUrl();
  console.log(`[SGA Totem] Carregando: ${url}`);
  mainWindow.loadURL(url);

  // Resiliência: se o servidor ainda não subiu, tenta novamente em 3s
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.warn(`[SGA Totem] Falha ao carregar (${errorCode}: ${errorDescription}). Tentando novamente em 3s...`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(url);
      }
    }, 3000);
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ─────────────────────────────────────────────────────────────────
// IPC: Listar Impressoras disponíveis no Windows
// ─────────────────────────────────────────────────────────────────
ipcMain.handle('get-printers', async () => {
  if (!mainWindow) return [];
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers;
  } catch (error) {
    console.error('[Print V7] Erro ao listar impressoras:', error);
    return [];
  }
});

// ─────────────────────────────────────────────────────────────────
// IPC: Impressão silenciosa com callback real + timeout de segurança
// ─────────────────────────────────────────────────────────────────
ipcMain.handle('print-ticket', async (_event, payload) => {
  console.log('[Print V7] Recebido comando de impressão...');

  const html = typeof payload === 'string' ? payload : payload?.html;
  const targetPrinter = typeof payload === 'object' ? payload?.printerName : undefined;

  if (!html) {
    return { success: false, error: 'Conteúdo HTML de impressão está vazio.' };
  }

  // Verifica impressoras disponíveis no SO
  let availablePrinters = [];
  if (mainWindow) {
    try {
      availablePrinters = await mainWindow.webContents.getPrintersAsync();
      console.log('[Print V7] Impressoras no sistema:', availablePrinters.map(p => `${p.name}${p.isDefault ? ' (Padrão)' : ''}`));
    } catch (e) {
      console.warn('[Print V7] Não foi possível verificar lista de impressoras:', e.message);
    }
  }

  const defaultPrinter = availablePrinters.find(p => p.isDefault);
  const printOptions = {
    silent: true,
    printBackground: true,
    margins: { marginType: 'none' },
  };

  if (targetPrinter) {
    printOptions.deviceName = targetPrinter;
  }

  const workerWindow = new BrowserWindow({
    show: false,
    width: 250,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const base64Html = Buffer.from(html, 'utf-8').toString('base64');
  const dataUrl = `data:text/html;charset=utf-8;base64,${base64Html}`;

  let settled = false;

  const safeClose = (win) => {
    if (win && !win.isDestroyed()) {
      try { win.close(); } catch (_) { }
    }
  };

  return new Promise((resolve) => {
    // Timeout global de 15s: garante que a Promise nunca trava para sempre
    const globalTimeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      console.error('[Print V7] TIMEOUT: impressão não concluída em 15s.');
      safeClose(workerWindow);
      resolve({ success: false, error: 'Timeout: a janela de impressão do Electron não respondeu.' });
    }, 15000);

    // Detecta crash do processo de renderização antes do load
    workerWindow.webContents.on('render-process-gone', (_event, details) => {
      if (settled) return;
      settled = true;
      clearTimeout(globalTimeout);
      console.error('[Print V7] Processo de renderização travou:', details.reason);
      safeClose(workerWindow);
      resolve({ success: false, error: `Processo falhou: ${details.reason}` });
    });

    workerWindow.webContents.on('did-finish-load', () => {
      if (settled) return;
      console.log('[Print V7] Conteúdo carregado no worker. Disparando .print()...');

      setTimeout(() => {
        // Callback real do .print() — captura falhas da impressora
        workerWindow.webContents.print(
          printOptions,
          (success, failureReason) => {
            if (settled) return;
            settled = true;
            clearTimeout(globalTimeout);

            if (success) {
              console.log('[Print V7] Job enviado ao Spooler com sucesso.');
            } else {
              console.error(`[Print V7] Falha na impressão: ${failureReason}`);
            }

            let formattedError = failureReason;
            if (!success) {
              if (!availablePrinters || availablePrinters.length === 0) {
                formattedError = 'Nenhuma impressora foi encontrada no Windows. Conecte uma impressora térmica ou configure no Painel de Controle.';
              } else if (!targetPrinter && defaultPrinter && /pdf|xps|onenote|fax/i.test(defaultPrinter.name)) {
                formattedError = `A impressora padrão "${defaultPrinter.name}" é uma impressora virtual que não aceita impressão silenciosa. Defina uma impressora física/térmica como padrão no Windows.`;
              } else {
                formattedError = failureReason || 'Verifique se a impressora térmica está ligada, conectada e com papel.';
              }
            }

            setTimeout(() => {
              safeClose(workerWindow);
              resolve(
                success
                  ? { success: true }
                  : { success: false, error: formattedError }
              );
            }, 1500);
          }
        );
      }, 500);
    });

    workerWindow.loadURL(dataUrl);
  });
});

