# Estágio 1: Build e Linting
FROM node:20-alpine AS builder

WORKDIR /app

# Copia os arquivos de dependência primeiro para aproveitar cache
COPY package.json package-lock.json* ./

# Instala todas as dependências (incluindo devDependencies necessárias pro eslint)
RUN npm ci

# Copia o restante do código
COPY . .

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

# Copia os arquivos gerados no build para a pasta do Nginx
COPY --from=builder /app/dist/renderer /usr/share/nginx/html

# Expõe a porta 80
EXPOSE 80

# Inicia o Nginx
CMD ["nginx", "-g", "daemon off;"]
