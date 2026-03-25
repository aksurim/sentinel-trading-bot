# ROTEIRO_VALIDACAO_FASE6_5_6.md

## Objetivo
Fechar os itens pendentes da Fase 6:
- 6.5 (fluidez e memoria por 30 minutos)
- 6.6 (auditoria DevTools Network sem dados sensiveis)

---

## Pre-condicoes
1. Backend e frontend em execucao.
2. Login funcional na dashboard.
3. Pelo menos 1 conta ativa para stream realtime.

Comandos recomendados:

```powershell
cd "D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot"
pnpm dev:all:safe
```

---

## Parte A — Validacao 6.5 (30 minutos)

### A.1 Fluxo de observacao
- Tempo total: 30 minutos continuos.
- Manter a tela `http://localhost:3000/dashboard` aberta.
- Observar:
  - BtcPriceChart atualizando
  - LatencyPanel atualizando
  - SignalFeed e LogTerminal sem travamento
  - Sidebar e navegacao sem engasgo

### A.2 Coleta de memoria
No Chrome/Edge:
1. Abrir DevTools (`F12`) > aba `Performance`.
2. Marcar opcao de `Memory`.
3. Capturar baseline no minuto 0.
4. Capturar novamente no minuto 15.
5. Capturar novamente no minuto 30.

Criterio sugerido:
- Variacao total de heap <= 15% apos aquecimento inicial.
- Sem crescimento monotono continuo sem queda.

### A.3 Resultado esperado
- Dashboard continua responsiva apos 30min.
- Memoria estabiliza (sem leak progressivo evidente).

---

## Parte B — Validacao 6.6 (DevTools Network)

### B.1 Escopo
Auditar respostas de REST e frames de WS para garantir ausencia de:
- `privateKey`
- `apiKey`
- `secret`
- `passphrase`

### B.2 Procedimento
1. DevTools > aba `Network`.
2. Filtrar por `Fetch/XHR` e `WS`.
3. Navegar por:
   - `/dashboard`
   - `/dashboard/accounts`
   - `/dashboard/exit-config`
4. Inspecionar payloads de resposta e frames recebidos.
5. Pesquisar por termos sensiveis usando busca do DevTools.

### B.3 Endpoints revisados em codigo
- `POST /auth/login` -> retorna apenas `access_token`
- `GET /accounts` -> dados publicos da conta
- `GET /accounts/:id` -> dados publicos da conta
- `PATCH /accounts/:id/toggle-active` -> dados publicos da conta
- `POST /accounts/:id/allowance/release` -> `success`, `txHashes`, `message`
- `POST /accounts/:id/trading-readiness` -> readiness/allowance sem segredo
- `GET/PUT/POST /accounts/:id/exit-config*` -> parametros de exit, sem segredo

### B.4 Resultado esperado
- Nenhuma resposta ou frame contendo chaves sensiveis.

---

## Registro final no CHECK_LIST
Ao concluir a validacao manual:
- Marcar em `CHECK_LIST.md`:
  - `6.5 -> Verificar dashboard fluida apos 30min`
  - `6.5 -> Verificar memoria nao cresce apos 30min`
  - `6.6 -> Verificar DevTools Network sem dados sensiveis`


