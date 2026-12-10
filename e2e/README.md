# Testes de ponta a ponta (E2E)

Navegador real (Chromium, Playwright) → front (Vite) → **API real** → **Postgres real**.
O SSO (barramento) é substituído por `fake-barramento.mjs`, que reconhece dois tokens de teste:

| Token (cookie `auth_token`) | Usuário | Permissões |
|---|---|---|
| `e2e-admin` | admin | `/admin`, `/operator`, `/workflows`, … |
| `e2e-operador` | operador | só `/operator` |

## Rodando localmente

```bash
npm run e2e:up      # Postgres + API (build do ../SGABack) em containers; portas 55433 / 3101
npm run e2e          # roda os cenários (sobe sozinho o barramento falso :3908 e o Vite :5174)
npm run e2e:reset    # derruba o stack E apaga o banco, e sobe de novo (estado limpo)
npm run e2e:down     # derruba tudo
```

- O back é construído do repositório irmão `../SGABack` (a branch que estiver em checkout). Para outro caminho:
  `E2E_BACK_CONTEXT=/caminho/SGABack npm run e2e:up`.
- Os dados-base (unidade, serviço, 2 guichês) são criados **pela API** no `global-setup.ts` (idempotente).
- Os cenários compartilham o banco e rodam em ordem, com 1 worker. Um cenário interrompido no meio (ex.: operador com
  senha chamada) pode deixar estado: use `npm run e2e:reset`.
- Falhas geram screenshot e trace em `test-results/` (`npx playwright show-trace <trace.zip>`).

## O que é coberto

| Arquivo | Cenário |
|---|---|
| `smoke.e2e.ts` | stack no ar; admin entra e vê a barra lateral do admin; operador é barrado em `/admin` |
| `fluxos.e2e.ts` | em `/admin/fluxos`: cria fluxo pelo painel lateral, reabre e adiciona uma sala a uma etapa; operador recebe 403 na API |
| `pagina-agendamento.e2e.ts` | em `/captacao/pagina`: altera o título e a página pública `/agendar` reflete; "Tirar do ar"/"Colocar no ar"; operador recebe 403 (valores originais são restaurados ao final) |
| `fila.e2e.ts` | totem emite senha; operador ocupa guichê, chama, inicia e finaliza (senha `finished` no banco) |
| `captacao.e2e.ts` | doador agenda pela tela pública (sem login), horário esgota (capacidade 1), 2º agendamento da mesma pessoa no dia é recusado; gestão faz check-in (gera senha na fila) e cancela pela tela do dia; operador atende a senha do check-in; operador sem perfil recebe 403 em `/api/admin/captacao/*`; a vitrine pública não expõe dados pessoais |
| `campanhas.e2e.ts` | assistente de 8 etapas até a revisão, criação (rascunho), listagem, ativar, vincular agenda, encerrar, excluir; validações do assistente e código repetido (409). |

## Escrevendo novos cenários

- Use as fixtures de `support/fixtures.ts`: `adminPage`, `operadorPage` (já autenticadas) e `seed` (ids dos dados-base).
- Prepare e confira dados pela API real com `support/api.ts` (`adminApi()`, `apiAs(token)`); evite depender de dados de
  outros cenários e dê nomes únicos (`Date.now()`) ao que criar.
- Prefira seletores por papel/nome acessível (`getByRole`, `getByLabel`).
- Se o front chamar uma rota do barramento que o falso não simula, ele loga `rota não simulada` — acrescente em
  `fake-barramento.mjs`.

## Captação: o que o stack precisa

- **CAPTCHA/e-mail**: o serviço `api` do compose roda com `NODE_ENV=development` + `CAPTACAO_CAPTCHA_DISABLED=true` (o back só
  dispensa o CAPTCHA com esse par; em `production` o opt-in é ignorado) e `CAPTACAO_PEPPER` (>= 32 caracteres; sem ele o
  agendamento responde 503). Não há SMTP: as agendas de teste usam `confirmationMode: NOTIFY_ONLY` (o agendamento nasce
  `AGENDADO`, sem depender de e-mail; o e-mail fica `SKIPPED`). `development` (e não `test`) evita o token mágico `test-token`.
- **Turnstile**: o `.env` do front pode ter `VITE_TURNSTILE_SITEKEY`; o widget carregaria o script de `challenges.cloudflare.com`
  (rede real). `simularTurnstile(context)` (`support/captacao.ts`) troca esse script por um stub que devolve o token na hora.
- **Rate limit / teto por rede**: o POST público limita por IP (10 a cada 10 min) e por agenda/dia (5 por rede). Como a API
  confia no último valor de `X-Forwarded-For` (`TRUST_PROXY_HOPS=1`), os cenários usam uma rede de teste própria
  (`redeUnica()`, cabeçalho no contexto do navegador ou na chamada à API), senão rodar a suíte duas vezes seguidas estouraria o limite.
- **Dados**: consentimento global e agendas são preparados pela API (`criarAgendaAtiva`, regra `DATE` em hoje+3 dias, 09:00-11:00,
  blocos de 30 min, 1 vaga). Nomes com prefixo `Agenda E2E` / `Campanha E2E`; o `global-setup` desativa/remove resíduos por esse prefixo.
  Agenda com agendamentos não pode ser excluída (só desativada). A senha do check-in é atendida pelo próprio cenário (não sobra na fila).
- Nome do doador não aceita dígitos (regra do back): use `doadorUnico()`. Trocar só o hash (`page.goto('/#/...')` na mesma página)
  não remonta a tela: os cenários passam por `about:blank` antes.
