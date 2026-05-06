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
