# Coletor BTC5m Window Study

Script de coleta analitica para estudar a janela operacional da estrategia 1
(4:00 ate 1:15 no countdown), comparando deltas Polymarket/Binance e
movimento de orderbook.

## Arquivo

- `scripts/collect-btc5m-window-study.ts`

## Entradas lidas no Redis

- `btc5m:window:live`
- `btc5m:orderbook:live`

## Saidas geradas

- `tmp/btc5m-window-study-<timestamp>.summary.json`
- `tmp/btc5m-window-study-<timestamp>.raw.json`

## Como rodar

```powershell
Set-Location "D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot"
pnpm --filter backend collect:btc5m:study -- --max-markets=3 --sample-ms=1000 --start-countdown=240 --stop-countdown=75
```

## Parametros

- `--max-markets` (default: `3`)
- `--sample-ms` (default: `1000`)
- `--start-countdown` (default: `240` segundos)
- `--stop-countdown` (default: `75` segundos)
- `--duration-seconds` (opcional, para limitar por tempo)

## Uso rapido para smoke test

```powershell
Set-Location "D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot"
pnpm --filter backend collect:btc5m:study -- --max-markets=1 --duration-seconds=30 --start-countdown=300 --stop-countdown=0
```

## Observacoes

- O coletor nao envia ordens.
- O coletor apenas registra dados para calibracao da estrategia.
- Para coleta util da estrategia 1, mantenha o recorte padrao `240 -> 75`.

