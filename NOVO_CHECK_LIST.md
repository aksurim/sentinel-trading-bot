# NOVO_CHECK_LIST — Sentinel Trading Bot

## Fonte Oficial de Execucao
- Este e o checklist oficial e ativo do projeto.
- O arquivo `ANTIGO_CHECK_LIST.md` permanece apenas como historico de consulta.
- Operacao real permanece bloqueada ate concluir Layout + Simulacao + Validacoes.

## Norte Atual (5 Pilares)
1. Layout e visibilidade operacional do simulador.
2. Simulacao com PnL correto e auditavel.
3. Licensing (key 30 dias + trava por MAC + painel).
4. Operacao real Polymarket (somente apos gates).
5. Novos mercados (somente apos BTC 5min estavel).

---

## FASE A — ALINHAMENTO DOCUMENTAL (AGORA)

### A.1 Governanca de documentos
- [ ] Atualizar `REGRAS_PROJETO.md` para referenciar `NOVO_CHECK_LIST.md` como roteiro oficial.
- [ ] Atualizar `AGENTS.md` para refletir estado real do monorepo e o novo roteiro oficial.
- [ ] Atualizar `README.md` para remover links de arquivos descartados/inexistentes.
- [ ] Definir regra objetiva: novo `.md` somente sob solicitacao explicita do operador.

### A.2 Contrato matematico da simulacao (V1)
- [ ] Registrar no `BLUEPRINT.md` o contrato V1 da simulacao:
  - Entrada/Saida por `MID`.
  - `pnl = stake * (exitMid - entryMid)`.
  - `retorno = stake + pnl`.
  - Sem fee/slippage nesta fase.
- [ ] Registrar exemplos numericos com UP e DOWN para auditoria manual.

### A.3 Limpeza de referencias legadas
- [ ] Remover dos docs oficiais referencias a arquivos descartados (ex.: `COMECE_AQUI.md`, `APROVACAO_OPERADOR.md` e afins).
- [ ] Validar que nenhum documento oficial aponta para arquivo inexistente.

---

## FASE B — PILAR 2 (SIMULACAO)

### B.1 Correcao base do motor
- [ ] Revisar leitura de precos para garantir consistencia de `MID` por lado (UP/DOWN).
- [ ] Ajustar calculo de entrada, saida e PnL conforme contrato V1.
- [ ] Logar por trade: `stake`, `entryMid`, `exitMid`, `pnl`, `retorno`, `saldoAntes`, `saldoDepois`.

### B.2 Validacao de simulacao
- [ ] Rodar lote de 50+ trades simulados.
- [ ] Conferir manualmente pelo menos 10 trades com calculadora.
- [ ] Registrar resultado consolidado em `CHANGE_LOG.md`.

### B.3 Evolucao planejada (V2)
- [ ] Definir contrato V2 com fee dinamico + slippage.
- [ ] Implementar V2 apenas depois da V1 estar estavel.

---

## FASE C — PILAR 1 (LAYOUT)

### C.1 Pagina de trade operacional
- [ ] Criar `/dashboard/trade` com layout 3 colunas.
- [ ] Coluna 1: feed de sinais operacional.
- [ ] Coluna 2: orderbook + latencia.
- [ ] Coluna 3: cockpit (status, pnl, winrate, ultimas operacoes).

### C.2 Indicadores de decisao
- [ ] Estado visual claro para `DRY_RUN` vs `REAL`.
- [ ] Destacar ultimo sinal e resultado sem ambiguidade.
- [ ] Garantir atualizacao em tempo real sem travamento visual.

### C.3 Audio operacional (depois da base)
- [ ] Implementar sons BUY/SELL/WIN/LOSS com Web Audio.
- [ ] Controle de volume e mute em settings.

---

## FASE D — PILAR 3 (LICENSING)

### D.1 Regras de acesso
- [ ] Definir modelo de chave por 30 dias.
- [ ] Definir vinculo por MAC cadastrado.
- [ ] Definir comportamento de bloqueio quando chave expirar.

### D.2 Painel de licenciamento
- [ ] Exibir tempo restante da key.
- [ ] Exibir status online do sistema.
- [ ] Exibir PnL por conta para monitoramento operacional.

---

## FASE E — PILAR 4 (OPERACAO REAL)
- [ ] Bloqueada ate concluir FASE B + FASE C + validacoes.
- [ ] Antes de codar, revisar `docs/polymarket/INDEX.md` e guias oficiais.
- [ ] So liberar com checklist de risco aprovado pelo operador.

## FASE F — PILAR 5 (NOVOS MERCADOS)
- [ ] Iniciar apenas apos BTC 5min estavel em simulacao e layout.
- [ ] Priorizar expansao gradual (um mercado por vez).

---

## Regra de Execucao
- Sempre executar em lotes pequenos com aprovacao do operador.
- Nao pular fases bloqueantes.
- Atualizar `CHANGE_LOG.md` ao final de cada bloco relevante.

