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
| `smoke.e2e.ts` | stack no ar; admin entra; operador é barrado em `/admin` |
| `fluxos.e2e.ts` | cria fluxo pela tela e adiciona sala a uma etapa sem recriar o fluxo (mesmo id de etapa); operador recebe 403 na API |
| `fila.e2e.ts` | totem emite senha; operador ocupa guichê, chama, inicia e finaliza (senha `finished` no banco) |

## Escrevendo novos cenários

- Use as fixtures de `support/fixtures.ts`: `adminPage`, `operadorPage` (já autenticadas) e `seed` (ids dos dados-base).
- Prepare e confira dados pela API real com `support/api.ts` (`adminApi()`, `apiAs(token)`); evite depender de dados de
  outros cenários e dê nomes únicos (`Date.now()`) ao que criar.
- Prefira seletores por papel/nome acessível (`getByRole`, `getByLabel`).
- Se o front chamar uma rota do barramento que o falso não simula, ele loga `rota não simulada` — acrescente em
  `fake-barramento.mjs`.
