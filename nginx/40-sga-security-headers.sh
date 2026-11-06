#!/bin/sh
# Gera /etc/nginx/snippets/sga-security-headers.conf a partir do template, com as variáveis do container:
#   FRAME_ANCESTORS    fontes permitidas em frame-ancestors (padrão 'self'). Ex.: "'self' https://portal.exemplo.gov.br"
#   CSP_MODE           report-only (padrão) | enforce  -> CSP de recursos (script/connect/frame...)
#   CSP_CONNECT_EXTRA  origens extras em connect-src (ex.: API em outra origem: "https://api.exemplo.gov.br wss://api.exemplo.gov.br")
# Valores com caracteres fora da lista segura caem no padrão (evita injeção de diretivas/cabeçalhos).
# Um '*' isolado (qualquer origem) também cai no padrão: anularia frame-ancestors (clickjacking) / connect-src.
# Curingas de subdomínio ("https://*.exemplo.gov.br") continuam permitidos.
set -eu

TEMPLATE=/etc/nginx/templates-sga/security-headers.conf.template
OUT=/etc/nginx/snippets/sga-security-headers.conf
SAFE='^[A-Za-z0-9:/.*_ '"'"'-]*$'

safe_or_default() { # nome valor padrão
  if [ -z "$2" ]; then printf '%s' "$3"; return; fi
  if printf '%s' "$2" | grep -Eq "$SAFE"; then printf '%s' "$2"; else
    echo "40-sga-security-headers: $1 com caracteres inválidos; usando o padrão." >&2
    printf '%s' "$3"
  fi
}

# nome valor padrão: se alguma palavra do valor for exatamente '*', avisa e devolve o padrão.
reject_bare_wildcard() {
  set -f # sem expansão de glob: '*' deve chegar literal ao teste
  for w in $2; do
    if [ "$w" = "*" ]; then
      echo "40-sga-security-headers: $1 contém '*' isolado (não permitido); usando o padrão." >&2
      set +f; printf '%s' "$3"
      return
    fi
  done
  set +f; printf '%s' "$2"
}

FRAME_ANCESTORS=$(safe_or_default FRAME_ANCESTORS "${FRAME_ANCESTORS:-}" "'self'")
FRAME_ANCESTORS=$(reject_bare_wildcard FRAME_ANCESTORS "$FRAME_ANCESTORS" "'self'")
[ -n "$FRAME_ANCESTORS" ] || FRAME_ANCESTORS="'self'"
CSP_CONNECT_EXTRA=$(safe_or_default CSP_CONNECT_EXTRA "${CSP_CONNECT_EXTRA:-}" "")
CSP_CONNECT_EXTRA=$(reject_bare_wildcard CSP_CONNECT_EXTRA "$CSP_CONNECT_EXTRA" "")

case "${CSP_MODE:-report-only}" in
  enforce) CSP_HEADER_NAME="Content-Security-Policy" ;;
  *) CSP_HEADER_NAME="Content-Security-Policy-Report-Only" ;;
esac

# X-Frame-Options só expressa "mesma origem" ou "nunca"; com domínios do portal a CSP é quem decide.
case "$FRAME_ANCESTORS" in
  "'self'") X_FRAME_OPTIONS_LINE='add_header X-Frame-Options "SAMEORIGIN" always;' ;;
  "'none'") X_FRAME_OPTIONS_LINE='add_header X-Frame-Options "DENY" always;' ;;
  *) X_FRAME_OPTIONS_LINE='# X-Frame-Options omitido: frame-ancestors lista domínios externos.' ;;
esac

export FRAME_ANCESTORS CSP_CONNECT_EXTRA CSP_HEADER_NAME X_FRAME_OPTIONS_LINE
mkdir -p /etc/nginx/snippets
envsubst '${FRAME_ANCESTORS} ${CSP_CONNECT_EXTRA} ${CSP_HEADER_NAME} ${X_FRAME_OPTIONS_LINE}' < "$TEMPLATE" > "$OUT"
echo "40-sga-security-headers: frame-ancestors=$FRAME_ANCESTORS csp=$CSP_HEADER_NAME"
