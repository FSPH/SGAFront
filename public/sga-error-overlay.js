// Overlay global de erro JS do SGA (diagnóstico interno). Arquivo externo para funcionar com CSP script-src 'self'.
// Páginas públicas (/#/agendar) não mostram o overlay de erro: ele exibe message/filename (detalhe técnico)
// ao cidadão. Nelas o erro só vai ao console e a tela segue com os estados de erro do próprio app.
function isPublicRoute() {
  var h = window.location.hash || '';
  var p = window.location.pathname || '';
  return /^#\/?agendar(\/|\?|$)/.test(h) || /^\/agendar(\/|$)/.test(p);
}
window.addEventListener('error', function(e) {
  if (isPublicRoute()) { console.error('Erro inesperado na página pública.'); return; }
  var errorDiv = document.getElementById('sga-global-error') || document.createElement('div');
  errorDiv.id = 'sga-global-error';
  errorDiv.style.position = 'fixed';
  errorDiv.style.top = '0';
  errorDiv.style.left = '0';
  errorDiv.style.width = '100%';
  errorDiv.style.backgroundColor = '#ef4444';
  errorDiv.style.color = '#ffffff';
  errorDiv.style.padding = '24px';
  errorDiv.style.zIndex = '999999';
  errorDiv.style.fontFamily = 'monospace';
  errorDiv.style.fontSize = '18px';
  errorDiv.style.fontWeight = 'bold';
  errorDiv.style.whiteSpace = 'pre-wrap';
  errorDiv.innerText = '⚠️ JS ERROR:\n' + e.message + '\n\nSource: ' + e.filename + '\nLine: ' + e.lineno + ':' + e.colno;
  if (!errorDiv.parentElement) {
    document.body.appendChild(errorDiv);
  }
});
window.addEventListener('unhandledrejection', function(e) {
  if (isPublicRoute()) { console.error('Falha inesperada na página pública.'); return; }
  var errorDiv = document.getElementById('sga-global-error') || document.createElement('div');
  errorDiv.id = 'sga-global-error';
  errorDiv.style.position = 'fixed';
  errorDiv.style.top = '0';
  errorDiv.style.left = '0';
  errorDiv.style.width = '100%';
  errorDiv.style.backgroundColor = '#f97316';
  errorDiv.style.color = '#ffffff';
  errorDiv.style.padding = '24px';
  errorDiv.style.zIndex = '999999';
  errorDiv.style.fontFamily = 'monospace';
  errorDiv.style.fontSize = '18px';
  errorDiv.style.fontWeight = 'bold';
  errorDiv.style.whiteSpace = 'pre-wrap';
  errorDiv.innerText = '⚠️ UNHANDLED REJECTION:\n' + (e.reason && (e.reason.message || e.reason));
  if (!errorDiv.parentElement) {
    document.body.appendChild(errorDiv);
  }
});
