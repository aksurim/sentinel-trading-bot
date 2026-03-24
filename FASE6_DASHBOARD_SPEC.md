# FASE 6 — DASHBOARD COMPLETO (VERSÃO MELHORADA)
## Especificação para atualizar o CHECK_LIST.md

> Substituir a Fase 6 atual por esta versão.
> Baseada na análise do projeto real + dados que o bot produz.

---

### 6.1 — Layout Base e Navegação

- [ ] Criar `src/components/layout/DashboardLayout.tsx`
  - [ ] Sidebar colapsável com ícones + labels PT-BR
  - [ ] TopBar fixa com: logo SENTINEL (glow verde), status de conexão, seletor de conta, relógio UTC, botão logout
  - [ ] StatusBar com 4 métricas ao vivo: PnL Hoje | Trades Hoje | Win Rate | Posições Abertas
  - [ ] Responsivo: sidebar some em telas < 1024px (menu hamburguer)
- [ ] Aplicar tema dark futurista com variáveis CSS do BLUEPRINT (já definidas em globals.css)
- [ ] Toaster global no layout (já implementado — confirmar que funciona em todas as páginas)
- [ ] **Verificar:** layout sem overflow em resolução 1366x768 e 1920x1080

### 6.2 — Página Overview (/dashboard) — Cockpit Operacional

Esta é a página mais importante. O operador precisa tomar decisões em <10 segundos.

- [ ] Grid principal 3 colunas:
  - [ ] Coluna 1 (40%): BtcPriceChart + LatencyPanel
  - [ ] Coluna 2 (35%): ActivePositions + SignalFeed
  - [ ] Coluna 3 (25%): LogTerminal

#### BtcPriceChart
- [ ] Criar `src/components/charts/BtcPriceChart.tsx`
- [ ] Usar `lightweight-charts` (TradingView — já instalado)
- [ ] Candles de 1min dos últimos 30 minutos (dados de `btc:candles:1m` do Redis via Socket.io)
- [ ] Linha horizontal tracejada = preço de referência do contrato ativo
- [ ] Área colorida: verde se BTC > referência, vermelho se abaixo
- [ ] Badge no canto: preço atual + variação % em tempo real
- [ ] **Verificar:** gráfico renderiza e atualiza sem rerender completo da página

#### LatencyPanel (vem da Fase 5.9 — integrar aqui)
- [ ] Criar `src/components/dashboard/LatencyPanel.tsx`
- [ ] Linha 1: lag atual em ms + badge VIÁVEL (verde) ou AGUARDANDO (amber)
- [ ] Linha 2: margem de execução disponível em ms
- [ ] Linha 3: preços lado a lado — Binance | Bitstamp | Coinbase | Oracle estimado
- [ ] Linha 4: probabilidade do oracle atualizar nos próximos 10s (barra de progresso)
- [ ] Sparkline dos últimos 20 lags (mini gráfico de linha)
- [ ] Atualiza via Socket.io evento `latency:update` (a cada 2s)
- [ ] **Verificar:** painel atualiza sem piscar ou rerender da página

#### ActivePositions
- [ ] Criar `src/components/dashboard/ActivePositions.tsx`
- [ ] Card por posição aberta com:
  - [ ] Nome do mercado (truncado) + slug
  - [ ] Badge YES ou NO (cores diferentes: ciano=YES, amber=NO)
  - [ ] Preço de entrada | Preço atual | PnL em $ e %
  - [ ] Tamanho da posição em USDC
  - [ ] Barra de progresso: tempo restante até resolução (com countdown em segundos)
  - [ ] Indicador de ExitManager: se estiver monitorando, mostrar ícone de olho
- [ ] PnL atualiza via Socket.io evento `position:update` (a cada 500ms)
- [ ] Evento `position:early_exit` → animar saída do card com resultado
- [ ] Estado vazio: "Nenhuma posição aberta" com ícone
- [ ] **Verificar:** countdown funciona sem drift (diferença < 1s em 60s)

#### SignalFeed
- [ ] Criar `src/components/dashboard/SignalFeed.tsx`
- [ ] Lista dos últimos 20 sinais em scroll vertical
- [ ] Por sinal:
  - [ ] Ícone ▲ (UP/verde) ou ▼ (DOWN/vermelho)
  - [ ] Estratégia (ex: "BTC 5min")
  - [ ] Confiança: barra colorida 0–100%
  - [ ] Status: EXECUTADO (verde) | REJEITADO (vermelho) | DRY_RUN (amber) | SKIP (cinza)
  - [ ] Motivo expandível: lagMultiplier, oracleBonus, confidence final
  - [ ] Timestamp relativo (ex: "há 12s")
- [ ] Novos sinais entram no topo com animação slide-down
- [ ] Atualiza via Socket.io eventos `signal:new`, `signal:executed`, `signal:rejected`, `signal:dry_run`
- [ ] **Verificar:** 20 sinais em sequência rápida não causam lag visual

#### LogTerminal
- [ ] Criar `src/components/terminal/LogTerminal.tsx`
- [ ] Terminal fundo preto, fonte JetBrains Mono, texto pequeno (12px)
- [ ] Scroll automático para o final quando novo log chega
- [ ] Syntax highlight por nível:
  - [ ] INFO = ciano (#00D4FF)
  - [ ] WARN = amber (#FFB800)
  - [ ] ERROR = vermelho (#FF3B5C)
  - [ ] TRADE = verde brilhante (#00FF88) — sempre em destaque
- [ ] Filtros: botões ALL | TRADE | ERROR | WARN
- [ ] Botão "Pausar scroll" — útil para ler logs sem perder posição
- [ ] Botão "Limpar" — limpa apenas a visualização, não o banco
- [ ] Máximo de 200 linhas em memória (circular buffer — sem leak)
- [ ] Atualiza via Socket.io evento `bot:log`
- [ ] **Verificar:** 200 logs seguidos não causam lentidão

### 6.3 — Qualidade de Dados em Tempo Real (CRÍTICO)

Todo dado ao vivo precisa indicar seu frescor. Sem isso o operador não sabe se está vendo dados reais ou stale.

- [ ] Criar hook `src/hooks/useDataFreshness.ts`
  - [ ] Recebe TTL esperado por fonte
  - [ ] Retorna: `status: 'LIVE' | 'STALE' | 'DEGRADED'` + `ageMs`
- [ ] Em cada widget realtime, mostrar badge de frescor:
  - [ ] LIVE = ponto verde pulsante
  - [ ] STALE = ponto amber estático + "Dado antigo Xs"
  - [ ] DEGRADED = ponto vermelho + "Fonte indisponível"
- [ ] TTLs por fonte:
  - [ ] btc:price:live → STALE se > 5s sem atualização
  - [ ] lag:current → STALE se > 10s
  - [ ] oracle:estimated_price → STALE se > 30s
  - [ ] position:update → STALE se > 3s
- [ ] Se fonte crítica cair (Binance WS): banner no topo da dashboard "⚠ Binance desconectada — bot pausado"
- [ ] **Verificar:** ao parar BinanceWsService, banner aparece em < 10s

### 6.4 — Páginas Secundárias

#### /dashboard/positions — Histórico de Posições
- [ ] Tabela com colunas: mercado, lado, entrada, saída, PnL, tipo de saída, data
- [ ] Filtros: período (hoje/7d/30d), lado (YES/NO), estratégia
- [ ] Ordenação por coluna
- [ ] Linha de totais: total investido, total PnL, win rate
- [ ] Badge especial para saídas antecipadas (exitType = EARLY_STOP_GAIN / EARLY_STOP_LOSS)
- [ ] **Verificar:** tabela com 100 posições não trava (usar paginação ou virtual scroll)

#### /dashboard/signals — Histórico de Sinais
- [ ] Tabela com: timestamp, estratégia, direção, confiança, status, motivo de rejeição
- [ ] Filtros por status e período
- [ ] Gráfico de pizza: distribuição EXECUTADO/REJEITADO/DRY_RUN/SKIP
- [ ] Métrica: taxa de conversão de sinais em trades
- [ ] Expandir linha para ver detalhes (lagMultiplier, oracleBonus, sinais 1-4 individuais)

#### /dashboard/strategies — Controle de Estratégias
- [ ] Toggle por estratégia por conta (BTC 5min, YES/NO Arb, Market Maker)
- [ ] Parâmetros editáveis por estratégia:
  - [ ] MIN_CONFIDENCE (slider 0.5 a 0.9)
  - [ ] MAX_POSITION_USDC (input numérico)
  - [ ] EXIT_STOP_GAIN_PRICE (input)
  - [ ] EXIT_STOP_LOSS_DELTA (input)
- [ ] Salvar via PATCH /accounts/:id/strategies
- [ ] **Verificar:** mudar parâmetro em runtime afeta próxima análise (sem restart)

#### /dashboard/settings — Configurações Globais
- [ ] Limites de risco globais: MAX_DAILY_LOSS_USDC, MAX_OPEN_POSITIONS
- [ ] Toggle DRY_RUN (com aviso visual claro quando desativado: "OPERANDO COM CAPITAL REAL")
- [ ] Status do sistema: versão, uptime, última inicialização
- [ ] Botão "Reiniciar conexões WS" (sem reiniciar o servidor)
- [ ] **Verificar:** toggle DRY_RUN mostra alerta de confirmação antes de desativar

### 6.5 — Performance de Frontend

- [ ] Stores Zustand com seletores granulares (evitar rerender global a cada tick)
- [ ] Frequência de atualização por canal:
  - [ ] Posições / exit: máximo 500ms
  - [ ] Latência / oracle: 2s
  - [ ] Métricas agregadas: 5s
  - [ ] Logs: imediato mas com buffer de 100ms para lotes
- [ ] Buffer circular para séries temporais (lag, preço, logs) com limite fixo
- [ ] Pausar animações quando aba em background (Page Visibility API)
- [ ] **Verificar:** dashboard fluida após 30min contínuos
- [ ] **Verificar:** memória do frontend não cresce após 30min (sem leak)

### 6.6 — Segurança de Interface

- [ ] Garantir que nenhum payload contém: privateKey, apiKey, secret, passphrase
- [ ] Frontend exibe apenas endereço truncado (0x1234...5678) — nunca completo
- [ ] Revisar todos os endpoints REST que o frontend chama — confirmar que retornam apenas dados públicos
- [ ] DRY_RUN=false → mostrar badge vermelho permanente "CAPITAL REAL" em toda a dashboard
- [ ] **Verificar:** DevTools Network não mostra dados sensíveis em nenhuma resposta

---

## ORDEM DE IMPLEMENTAÇÃO DA FASE 6

```
6.1 → Layout base + navegação (fundação)
6.3 → Hook de frescor de dados (sem isso os widgets ficam cegos)
6.2 → Overview: LogTerminal primeiro (mais simples, usa dados já prontos)
      → depois SignalFeed
      → depois ActivePositions
      → depois BtcPriceChart
      → por último LatencyPanel (vem da 5.9)
6.4 → Páginas secundárias (positions → signals → strategies → settings)
6.5 → Performance (só depois de ter tudo funcionando)
6.6 → Revisão de segurança (sempre ao final, antes de produção)
```

---

## CRITÉRIO DE QUALIDADE PARA A FASE 6

O operador deve conseguir responder estas perguntas em menos de 10 segundos olhando a dashboard:

1. O bot está funcionando agora? (heartbeat + conexões)
2. Tenho alguma posição aberta? (ActivePositions)
3. O lag está viável para operar? (LatencyPanel)
4. Qual foi o último sinal e foi executado? (SignalFeed)
5. Houve algum erro recente? (LogTerminal filtrado por ERROR)
6. Quanto ganhei/perdi hoje? (StatusBar)

Se qualquer uma dessas perguntas demorar mais de 10 segundos para ser respondida visualmente, a fase 6 não está completa.
