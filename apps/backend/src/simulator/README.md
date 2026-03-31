# Simulator Module

Modulo de simulacao da dashboard.

## Objetivo

Permitir teste operacional sem ordem real, com:

- carteira inicial: `$50.00`
- aposta maxima por operacao: `$2.00`
- botao ligar/desligar por conta
- historico de BUY/SELL para exibicao na aba Trade

## Endpoints

- `GET /simulator/:accountId/state`
- `POST /simulator/:accountId/toggle` body: `{ "enabled": true|false }`
- `POST /simulator/:accountId/reset?confirm=true`

Todos protegidos por `JwtAuthGuard`.

## Loop de simulacao

- intervalo: 3s
- abre BUY se nao houver posicao e houver saldo
- fecha SELL apos curto intervalo
- atualiza saldo, posicao aberta e historico
- preco de entrada/saida usa `midpoint` do token no orderbook Polymarket (nao BTC spot)

## Armazenamento

Persistencia em Redis por conta:

- estado: `simulator:state:{accountId}`
- trades: `simulator:trades:{accountId}`
- contas ativas: `simulator:active_accounts`


