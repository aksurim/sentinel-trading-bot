# Sentinel Trading Bot

Bot de trading automatizado para Polymarket, com foco inicial na estrategia BTC 5min.

## Estado atual do repositorio
- Projeto em fase de fundacao.
- Codigo implementado no momento: `src/index.ts`.
- Build TypeScript disponivel via `npm run build`.
- Configuracao strict ativa em `tsconfig.json`.

## Documentos de referencia (ordem recomendada)
1. `REGRAS_PROJETO.md`
2. `BLUEPRINT.md`
3. `CHECK_LIST.md`
4. `AGENT_CONTEXT.md`
5. `docs/polymarket/INDEX.md`

## Documentacao Polymarket (fonte de verdade)
Caminho local:
`D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\`

Guias rapidos principais:
- `docs/polymarket/01_mercados_btc5min.md`
- `docs/polymarket/02_autenticacao.md`
- `docs/polymarket/03_ordens.md`
- `docs/polymarket/04_websocket.md`
- `docs/polymarket/05_fees_ticksize.md`
- `docs/polymarket/06_posicoes_resolucao.md`
- `docs/polymarket/07_contratos_enderecos.md`
- `docs/polymarket/08_erros_rate_limits.md`

## Workflow tecnico atual
### Build
```bash
npm run build
```

Saida esperada: arquivos compilados em `dist/`.

## Regras essenciais de desenvolvimento
- Idioma padrao: PT-BR em comunicacao e documentacao.
- Nao usar `any` em TypeScript.
- Nao expor private keys, secrets ou seeds.
- Nao hardcodar endpoints, contratos ou fees sensiveis.
- Seguir o proximo item pendente de `CHECK_LIST.md` sem pular fases.

## Proximo passo recomendado
- Iniciar pelo primeiro item `[ ]` de `CHECK_LIST.md` (fase 1.1), implementando uma etapa por vez e validando antes de avancar.

