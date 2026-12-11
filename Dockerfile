# Estágio 1: Build e Linting
FROM node:20-alpine AS builder

WORKDIR /app

# Copia os arquivos de dependência primeiro para aproveitar cache
COPY package.json package-lock.json* ./

# Instala todas as dependências (incluindo devDependencies necessárias pro eslint)
RUN npm ci

# Copia o restante do código
COPY . .

# Chave PÚBLICA do site Cloudflare Turnstile (CAPTCHA da página /#/agendar). Vira constante no bundle: precisa
# estar definida ANTES do build (--build-arg VITE_TURNSTILE_SITEKEY=...). Vazia = widget desativado.
ARG VITE_TURNSTILE_SITEKEY=""
ENV VITE_TURNSTILE_SITEKEY=$VITE_TURNSTILE_SITEKEY

# Empresa (slug) assumida nas páginas públicas quando a URL não traz ?empresa=. Também vira constante no bundle.
ARG VITE_EMPRESA_PADRAO="padrao"
ENV VITE_EMPRESA_PADRAO=$VITE_EMPRESA_PADRAO

# Roda o linting para barrar o build em caso de erro de sintaxe/boas práticas
RUN npm run lint

# Roda o build da aplicação React/Vite (dist/renderer)
RUN npm run build

# Estágio 2: Servidor Web (Nginx) de Alta Performance
FROM nginx:alpine

# Instalar curl para healthcheck confiável (BusyBox wget pode não estar disponível)
RUN apk add --no-cache curl

# Remove as configurações padrão do Nginx
RUN rm -rf /usr/share/nginx/html/*

# Copia a configuração personalizada do Nginx (para lidar com rotas do React)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Cabeçalhos de segurança: template + script do entrypoint oficial (/docker-entrypoint.d) que gera o snippet no start
# a partir de FRAME_ANCESTORS / CSP_MODE / CSP_CONNECT_EXTRA. Também roda no build para o `nginx -t` ter um padrão.
COPY nginx/security-headers.conf.template /etc/nginx/templates-sga/security-headers.conf.template
COPY nginx/40-sga-security-headers.sh /docker-entrypoint.d/40-sga-security-headers.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-sga-security-headers.sh \
    && chmod +x /docker-entrypoint.d/40-sga-security-headers.sh \
    && /docker-entrypoint.d/40-sga-security-headers.sh \
    && nginx -t

# Copia os arquivos gerados no build para a pasta do Nginx
COPY --from=builder /app/dist/renderer /usr/share/nginx/html

# Expõe a porta 80
EXPOSE 80

# Inicia o Nginx (o entrypoint oficial regenera os cabeçalhos de segurança com as envs do container)
CMD ["nginx", "-g", "daemon off;"]
