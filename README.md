# 🚀 SGA - Sistema de Gestão de Atendimento

O **SGA** é uma solução completa para gestão de filas e atendimento presencial, composta por um backend robusto em Node.js e um frontend moderno com suporte a Totens de autoatendimento via Electron.

---

## 🏗️ Arquitetura do Projeto

O sistema é dividido em dois repositórios principais:

1.  **SGABack**: API Serverless/Edge-ready construída com **Hono**, **Prisma ORM** e **WebSockets** para atualizações em tempo real.
2.  **SGAFront**: Dashboard administrativo, Painel do Operador, Painel de Senhas (TV) e **Totem** (via Electron para suporte a impressão térmica).

---

## 🛠️ Tecnologias Utilizadas

### Backend (`SGABack`)
*   **Hono**: Framework web ultra-rápido para Node.js.
*   **Prisma**: ORM moderno para interação com banco de dados.
*   **WebSockets (ws)**: Comunicação bidirecional para chamadas de senhas instantâneas.
*   **Zod**: Validação rigorosa de esquemas e tipos.

### Frontend (`SGAFront`)
*   **React 19**: Interface reativa e moderna.
*   **Vite**: Ferramenta de build extremamente rápida.
*   **Tailwind CSS**: Estilização premium e responsiva.
*   **Electron**: Wrapper para o Totem, permitindo integração direta com impressoras térmicas.
*   **Lucide React**: Biblioteca de ícones consistente.
*   **Recharts**: Visualização de dados estatísticos (BI) no Admin.

---

## 📥 Instalação e Configuração

### 1. Pré-requisitos
*   Node.js (v18 ou superior)
*   npm ou yarn
*   Banco de Dados PostgreSQL (recomendado Neon.tech)

### 2. Configurando o Backend (`SGABack`)
1.  Acesse a pasta do backend: `cd SGABack`
2.  Instale as dependências: `npm install`
3.  Configure o arquivo `.env` com `DATABASE_URL` e `PORT=3001`.
4.  Sincronize o banco: `npm run prisma:push`
5.  Inicie: `npm run dev`

### 3. Configurando o Frontend (`SGAFront`)
1.  Acesse a pasta do frontend: `cd SGAFront`
2.  Instale as dependências: `npm install`
3.  Configure o arquivo `.env` com `VITE_API_URL` e `VITE_WS_URL`.
4.  Inicie: `npm run dev`

---

## 🚀 Rodando o Totem (Desenvolvimento)
Se você precisar da integração com a impressora térmica em modo de desenvolvimento:
```bash
npm run totem
```

---

## 📦 Gerando o Executável (Build Final)
Para gerar o executável (.exe) do Totem para Windows:

1.  **Gere o bundle do Frontend**:
    ```bash
    npm run build
    ```
    *Isso criará a pasta `dist` com os arquivos otimizados do React.*

2.  **Gere o executável do Electron**:
    ```bash
    npm run build:totem
    ```
    *O arquivo final será gerado na pasta `dist-electron`. O formato configurado é **Portable** (executável único que não requer instalação).*

---

## 🖥️ Módulos do Sistema
*   **Painel Administrativo**: Gestão completa de unidades, serviços e fluxos.
*   **Dashboard BI**: Visualização de tempos médios e performance.
*   **Módulo Operador**: Interface de chamada e atendimento.
*   **Módulo Totem**: Autoatendimento com QR Code e Impressão Térmica.
*   **Painel de Exibição**: Tela de TV para visualização das chamadas.

---

**Desenvolvido por SGA Team** 🕵️‍♂️

---

## 📅 Página pública de agendamento do doador (`/#/agendar`)

Página aberta (sem login) para o doador escolher agenda, dia e horário. Rotas (HashRouter, sem `ProtectedRoute`):

| Rota | O que é |
|---|---|
| `/#/agendar` | Lista de agendas ativas, com filtros por serviço e unidade |
| `/#/agendar/:slug` | Fluxo: data e horário, dados e consentimentos, comprovante |
| `/#/agendar/agendamento/:token` | Consulta pelo código: confirmar (se pendente), cancelar, excluir meus dados |

O token vai **só no fragmento (`#`)**: o navegador não o envia ao servidor nem em `Referer`, e o front nunca o grava em
`localStorage`, query string ou log. O `manageToken` do POST aparece uma única vez no comprovante (só em memória).

### Botão no portal

No portal, o botão é apenas um link para `https://<sga>/#/agendar` (ou direto para uma agenda: `https://<sga>/#/agendar/<slug>`).
Para o portal **embutir** a página em `<iframe>`, ele precisa estar em `FRAME_ANCESTORS` (abaixo).

### Variáveis (build e container)

| Variável | Onde | Para quê |
|---|---|---|
| `VITE_TURNSTILE_SITEKEY` | **build** (`--build-arg`; no GitHub: variável de repositório `VITE_TURNSTILE_SITEKEY`) | Chave **pública** do Cloudflare Turnstile. Vira constante no bundle. Sem ela o widget mostra um aviso e o back decide se aceita o POST sem token (em produção o back exige o token nos modos sem confirmação por e-mail). |
| `FRAME_ANCESTORS` | **runtime** (container) | Quem pode embutir o SGA em iframe. Padrão `'self'`. Ex.: `"'self' https://portal.exemplo.gov.br"`. |
| `CSP_MODE` | runtime | `report-only` (padrão: só registra violações no console) ou `enforce` (bloqueia). |
| `CSP_CONNECT_EXTRA` | runtime | Origens extras em `connect-src` quando a API está em outra origem (ex.: `"https://api.exemplo.gov.br wss://api.exemplo.gov.br"`). |

O backend precisa de `CAPTACAO_PUBLIC_ORIGINS` com a origem do SGA, `CAPTACAO_CAPTCHA_SECRET` e links de e-mail no formato
`https://<sga>/#/agendar/agendamento/{token}` (ver `SGABack/docs/captacao.md`, "Página pública de agendamento no SGA").

### Cabeçalhos de segurança e `frame-ancestors`

O `nginx.conf` envia em todo o SPA `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Content-Security-Policy: frame-ancestors ...` e uma CSP de recursos (`script-src`/`frame-src` liberam
`https://challenges.cloudflare.com` para o Turnstile; `connect-src 'self'`). Campanhas da Captação (CEP e mapa) acrescentam `connect-src` para `https://viacep.com.br` e `https://nominatim.openstreetmap.org` e `frame-src` para `https://www.openstreetmap.org` (o embed carrega os tiles dentro do próprio iframe, então `img-src` não muda). O arquivo de cabeçalhos é **gerado no start do
container** (`nginx/40-sga-security-headers.sh`, `envsubst` sobre `nginx/security-headers.conf.template`) e incluído em cada
`location` com `add_header` (no nginx, `add_header` dentro de um `location` anula os do `server`). Valores com caracteres
fora da lista segura são descartados (voltam ao padrão), evitando injeção de diretivas. Um `*` isolado em `FRAME_ANCESTORS` ou `CSP_CONNECT_EXTRA` também é rejeitado (volta ao
padrão, com aviso no log do entrypoint); curingas de subdomínio como `https://*.exemplo.gov.br` continuam válidos.

**Limitação importante:** o `index.html` é o mesmo para o admin e para `/#/agendar` (a rota vive no hash, invisível ao
servidor). Por isso `FRAME_ANCESTORS` vale para o SPA inteiro: liste **somente** domínios do portal institucional. O admin
nunca fica embutível por qualquer domínio (o padrão é `'self'`), mas fica embutível pelos domínios que você listar. Se isso
for inaceitável, sirva a página pública em outro host/`server_name` do nginx (mesmo build, outro `FRAME_ANCESTORS`) e deixe
o host do admin com `'self'`.

Antes de passar `CSP_MODE=enforce`, abra o admin, o Totem e o Painel (TV) e confira que o console não registra violações da
CSP. `frame-ancestors` é sempre aplicado (independe de `CSP_MODE`).

### Borda (nginx)

- `/api/public/` tem `limit_req` (20 req/s por IP, burst 40, resposta 429) e `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`
  (o backend resolve o IP do cliente por `TRUST_PROXY_HOPS`). Atrás de Cloudflare/balanceador o IP visto pelo nginx é o do
  proxy: configure `set_real_ip_from` e `real_ip_header` para limitar por cliente real.
- O SGA precisa estar publicado na internet (domínio, HTTPS, idealmente WAF/Cloudflare) para os doadores acessarem.

#### Real IP atrás do Cloudflare (M1/M2)

Atrás do Cloudflare o `$remote_addr` do nginx é o IP da borda, então `limit_req` (por `$binary_remote_addr`) limitaria o
mundo inteiro como um só cliente. No `server` (ou `http`) do nginx de produção, restaure o IP real:

```nginx
# Faixas oficiais: https://www.cloudflare.com/ips-v4 e https://www.cloudflare.com/ips-v6 (um set_real_ip_from por faixa;
# mantenha atualizadas). Exemplo parcial:
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 2400:cb00::/32;
real_ip_header CF-Connecting-IP;
real_ip_recursive on;
```

- **O origem só deve aceitar tráfego do Cloudflare/nginx** (firewall/security group liberando apenas as faixas do Cloudflare
  e o nginx na frente da API). Se qualquer um alcançar o origem direto, pode forjar `CF-Connecting-IP`/`X-Forwarded-For` e
  burlar rate limit e auditoria. `set_real_ip_from` só confia em cabeçalhos vindos dessas faixas.
- Relação com `TRUST_PROXY_HOPS` (backend): o nginx anexa o IP ao `X-Forwarded-For` (`$proxy_add_x_forwarded_for`) e o back
  conta saltos a partir da direita. Com `real_ip_header CF-Connecting-IP`, `$remote_addr` já é o cliente, então o nginx
  entrega `X-Forwarded-For: <cliente>` e `TRUST_PROXY_HOPS` deve contar apenas os proxies entre o back e o cliente
  (normalmente 1: o nginx). Se o `X-Forwarded-For` do Cloudflare for repassado, ajuste o número de saltos de acordo. Não altere
  os limites sem revisar esse par.

### Token do agendamento nos logs (A1/B3)

O token de gestão do agendamento viaja no path (`/api/public/captacao/agendamentos/<token>[/acao]`). O `nginx.conf` define
`map $request_uri $sga_safe_request_uri` e o `log_format sga_safe`, aplicado ao `access_log` do server inteiro: o token (e a
query) saem do log, e o `$http_referer` não é registrado. Também é redigido o link cru `/agendar/agendamento/<token>` (sem
`#`, chega ao nginx antes do SPA). Nunca use `$request`/`$request_uri` crus em outro `log_format`.

Pendências fora deste repositório (precisam da mesma redação):

- **Cloudflare / balanceador / WAF / CDN**: logs de acesso (Logpush, Instant Logs, ALB/ELB) registram a URL completa;
  configure redação/mascaramento do path `/api/public/captacao/agendamentos/*` ou exclua essas rotas do log.
- **`error_log` do nginx**: em falhas de upstream registra `request: "GET /uri ..."` com o URI cru e não é redigível por
  `log_format`; mantenha-o restrito (nível `crit`/acesso limitado) ou não o exporte para ferramentas de terceiros.
- **B3**: o link do e-mail usa `/#/agendar/agendamento/{token}` (o fragmento não vai ao servidor). Quem digitar o link cru
  sem `#` ainda chega ao `index.html`, mas o token fica redigido no access log; não há redirecionamento no nginx porque
  ele não poderia mover o token para o fragmento sem tê-lo recebido.
