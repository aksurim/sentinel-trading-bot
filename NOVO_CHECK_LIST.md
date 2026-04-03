# NOVO_CHECK_LIST — Sentinel Trading Bot

## Fonte Oficial de Execucao
- Este e o checklist oficial e ativo do projeto.
- O arquivo `ANTIGO_CHECK_LIST.md` permanece apenas como historico de consulta.
- Operacao real permanece bloqueada ate concluir Layout + Simulacao + Validacoes.

## Norte Atual (5 Pilares)
1. Layout e visibilidade operacional do simulador.
2. Simulacao com PnL correto e auditavel.
3. Operacao real Polymarket (somente apos gates).
4. Licensing (key 30 dias + trava por MAC + painel).
5. Novos mercados (somente apos BTC 5min estavel).

---

## FASE A — ALINHAMENTO DOCUMENTAL (AGORA)

### A.1 Governanca de documentos
- [x] Atualizar `REGRAS_PROJETO.md` para referenciar `NOVO_CHECK_LIST.md` como roteiro oficial.
- [x] Atualizar `AGENTS.md` para refletir estado real do monorepo e o novo roteiro oficial.
- [x] Atualizar `README.md` para remover links de arquivos descartados/inexistentes.
- [x] Definir regra objetiva: novo `.md` somente sob solicitacao explicita do operador.

### A.2 Contrato matematico da simulacao (V1)
- [x] Registrar no `BLUEPRINT.md` o contrato V1 da simulacao:
  - Entrada/Saida por `MID`.
  - `pnl = stake * (exitMid - entryMid)`.
  - `retorno = stake + pnl`.
  - Sem fee/slippage nesta fase.
- [x] Registrar exemplos numericos com UP e DOWN para auditoria manual.

### A.3 Limpeza de referencias legadas
- [x] Remover dos docs oficiais referencias a arquivos descartados (ex.: `COMECE_AQUI.md`, `APROVACAO_OPERADOR.md` e afins).
- [x] Validar que nenhum documento oficial aponta para arquivo inexistente.

---

## FASE B — PILAR 2 (SIMULACAO)

### B.1 Correcao base do motor
- [x] Revisar leitura de precos para garantir consistencia de `MID` por lado (UP/DOWN).
- [x] Ajustar calculo de entrada, saida e PnL conforme contrato V1.
- [x] Logar por trade: `stake`, `entryMid`, `exitMid`, `pnl`, `retorno`, `saldoAntes`, `saldoDepois`.

### B.1.1 Hardening operacional (pre-B.2)
- [x] Reduzir spam de `WARN` de heartbeat sem `heartbeat_id` na dashboard.
- [x] Bloquear `Ligar BOT` enquanto janela/delta nao estiverem prontos (gate determinante).
- [x] Tornar Cockpit da tela Trade funcional com registros visiveis de BUY/SELL/saldo.
- [x] Exibir saldo real da conta selecionada no topo da dashboard.

### B.1.2 Ajustes finais de leitura operacional (pre-B.2)
- [x] Alinhar PnL da simulacao ao contrato V1 simplificado por stake no runtime da Trade.
- [x] Padronizar exibicao de saldo real no topo com duas casas decimais.
- [x] Fazer card de Sinal Atual expirar apos inatividade.
- [x] Substituir card de fluxo vazio por caixas UP/DOWN com MID em centavos.
- [x] Remover card de latencia da Trade e manter indicacao sutil de lag no cockpit.
- [x] Corrigir mapeamento semantico de `Para cima`/`Para baixo` apos rollover (tokenId Yes/No -> UP/DOWN).

### B.1.3 Governanca operacional do simulador e cockpit (pre-B.2)
- [x] Tornar variaveis criticas do simulador configuraveis por ambiente (`SIMULATOR_*`) e por conta (`extraConfig.simulator`).
- [x] Aplicar confirmacao por ticks para liquidação precoce e stop-loss com parametros ajustaveis.
- [x] Corrigir contagem cumulativa de trades para nao travar em limite visual da tabela.
- [x] Expor no cockpit diferenca entre `registros exibidos` e `total de registros`.
- [x] Auditar telas defasadas e aplicar acao imediata: manter/corrigir/ocultar temporariamente.

### B.1.4 Fechamento pre-B.2 (UX + seguranca operacional)
- [x] Corrigir drawdown para usar patrimonio (equity) e nao pausar com posicao aberta.
- [x] Separar visualmente `SIMULADOR` e `CONTA REAL (PREFLIGHT)` na tela Trade.
- [x] Eliminar `undefined` no resumo de sinais e padronizar fallback de confianca (`N/D`).
- [x] Consolidar `maximo de posicoes abertas` no Settings e remover card de risco duplicado em somente leitura.

### B.2 Validacao de simulacao
- [x] Rodar lote de 50+ trades simulados.
- [x] Conferir manualmente pelo menos 10 trades com calculadora.
- [x] Registrar resultado consolidado em `CHANGE_LOG.md`.

### B.3 Evolucao planejada (V2)
- [x] Definir contrato V2 com fee dinamico + slippage.
- [x] Implementar V2 apenas depois da V1 estar estavel.

---

## FASE C — PILAR 1 (LAYOUT)

### C.1 Pagina de trade operacional
- [x] Criar `/dashboard/trade` com layout 3 colunas.
- [x] Coluna 1: feed de sinais operacional.
- [x] Coluna 2: orderbook + latencia.
- [x] Coluna 3: cockpit (status, pnl, winrate, ultimas operacoes).

### C.2 Indicadores de decisao
- [x] Estado visual claro para `DRY_RUN` vs `REAL`.
- [x] Destacar ultimo sinal e resultado sem ambiguidade.
- [x] Garantir atualizacao em tempo real sem travamento visual.

### C.3 Audio operacional (depois da base)
- [x] Implementar sons BUY/SELL/WIN/LOSS com Web Audio.
- [x] Controle de volume e mute em settings.

---

## FASE R — PILAR 4 (OPERACAO REAL)

### R.0 Governanca obrigatoria (antes de qualquer codigo de ordem real)
- [x] Executar toda a FASE R em branch dedicada fora da `main` (ex.: `feature/fase-r-*`).
- [x] Confirmar leitura completa dos guias: `INDEX.md`, `SUMARIO_RAPIDO.md`, `03_ordens.md`, `04_websocket.md`, `05_fees_ticksize.md`, `08_erros_rate_limits.md`.
- [x] Bloquear qualquer envio real enquanto existir item pendente em `R.1` ate `R.6`.

### R.1 Contrato operacional e limites (sem ordem real)
- [x] Consolidar contrato de execucao real: `FOK` para entradas BTC 5min, sem excecao.
- [x] Consolidar politica de fee/tick: `feeRateBps` dinamico + validacao de tick size antes de assinar.
- [x] Consolidar limites conservadores de rate limit (bot) e estrategia de backoff para `429/425/503`.

### R.2 Dados de mercado WS-first (sem polling agressivo)
- [x] Validar fluxo WS mercado (`/ws/market`) como fonte primaria de `best_bid_ask`, `book`, `market_resolved`.
- [x] Garantir keepalive `PING/PONG` e reconexao com re-subscribe deterministico.
- [x] Garantir fallback degradado quando WS ficar `STALE`, sem loop agressivo de `GET /book`.

### R.3 Preflight por conta (sem enviar ordem)
- [x] Validar credenciais L1/L2 por conta ativa e assinatura EIP-712 sem expor segredos.
- [x] Validar readiness BUY/SELL por conta (saldo + allowance + token correto).
- [x] Validar bloqueio automatizado de conta quando readiness estiver invalido.

### R.4 Dry-run auditavel de producao (ainda sem capital real)
- [ ] Executar bateria DRY_RUN com trilha auditavel completa (`priceSource`, `midpoint`, `feeRateBps`, `orderbookSnapshot`).
- [ ] Validar `RiskService` bloqueando cenarios de expiracao, limite de posicoes e perda diaria.
- [ ] Validar idempotencia operacional (`salt` unico, sem duplicidade de ordem).

### R.5 Go/No-Go formal com operador
- [ ] Montar checklist final de risco com evidencias objetivas da R.1-R.4.
- [ ] Aprovar explicitamente com operador humano antes de habilitar `DRY_RUN=false`.
- [ ] Definir valor minimo de validacao real (capital reduzido) e janela de observacao assistida.

### R.6 Validacao real controlada (micro-lote)
- [ ] Habilitar `DRY_RUN=false` somente para conta/mercado aprovado.
- [ ] Executar micro-lote inicial e registrar resultado completo (entrada, saida, fee real, latencia, erro/retry).
- [ ] Encerrar etapa com decisao formal: manter, ajustar ou rollback para `DRY_RUN=true`.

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


## FASE F — PILAR 5 (NOVOS MERCADOS)
- [ ] Iniciar apenas apos BTC 5min estavel em simulacao e layout.
- [ ] Priorizar expansao gradual (um mercado por vez).

---

## Regra de Execucao
- Sempre executar em lotes pequenos com aprovacao do operador.
- Nao pular fases bloqueantes.
- Atualizar `CHANGE_LOG.md` ao final de cada bloco relevante.

