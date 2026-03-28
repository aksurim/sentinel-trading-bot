# PROTOCOLO DE RESOLUCAO SABIA (PRS)

## Regra-mae
Nenhuma alteracao entra sem:
1) hipotese explicita,
2) metrica de sucesso,
3) teste com janela definida,
4) criterio GO/NO-GO,
5) plano de rollback.

## Template obrigatorio por mudanca
- Hipotese:
- Metrica:
- Janela de teste:
- Criterio GO:
- Criterio NO-GO:
- Rollback:

## Metricas minimas observaveis
- taxa de ciclos com decisao != SKIP
- sinais publicados por hora
- paper trades por mercado
- PnL liquido (apos fee/slippage simulado)
- drawdown maximo
- latencia media/p95 de ciclo

## Regra de promocao para REAL
Somente apos:
- 48h DRY_RUN estavel
- PnL liquido >= 0
- drawdown dentro do limite
- sem falha critica/restart manual

