# AGENTS.md — Sentinel Trading Bot

## Escopo e estado atual
- Este repositório está em monorepo (`apps/`, `packages/`, `docs/`, `scripts/`) com backend e frontend já estruturados.
- Trate `NOVO_CHECK_LIST.md` como roteiro oficial ativo e execute sempre o próximo item `[ ]` sem pular fases.
- Use `ANTIGO_CHECK_LIST.md` apenas como histórico de referência.

## Regra objetiva para novos documentos
- Não criar novo arquivo `.md` por iniciativa própria.
- Criar novo `.md` somente sob solicitação explícita do operador.
- Quando um registro for necessário e já houver documento oficial adequado, atualizar o documento existente.

## Ordem de leitura obrigatória (antes de codar)
1. `REGRAS_PROJETO.md`
2. `BLUEPRINT.md`
3. `NOVO_CHECK_LIST.md`
4. `ANTIGO_CHECK_LIST.md` (somente consulta)
5. `AGENT_CONTEXT.md`
6. `docs/polymarket/INDEX.md` (quando houver integração Polymarket)

## Convenções obrigatórias do projeto
- Idioma padrão: PT-BR em documentação, mensagens e comentários de desenvolvimento.
- Segurança primeiro: nunca expor private key, segredo, seed ou credenciais em logs/código.
- TypeScript strict: proibido usar `any`; prefira tipos explícitos e `unknown` + type guards.
- Não hardcode endpoints, contratos, fees ou parâmetros sensíveis; centralizar em configuração.
- Toda lógica de execução de ordens deve passar por validação de risco (padrão definido em `REGRAS_PROJETO.md`).

## Protocolo Polymarket (Santo Graal)
- Fonte de verdade: `docs/polymarket/`.
- Antes de implementar API/WS/ordens, consulte primeiro os guias rápidos:
  - `docs/polymarket/01_mercados_btc5min.md`
  - `docs/polymarket/02_autenticacao.md`
  - `docs/polymarket/03_ordens.md`
  - `docs/polymarket/04_websocket.md`
  - `docs/polymarket/05_fees_ticksize.md`
  - `docs/polymarket/06_posicoes_resolucao.md`
  - `docs/polymarket/07_contratos_enderecos.md`
  - `docs/polymarket/08_erros_rate_limits.md`
- Se faltar detalhe, consultar `docs/polymarket/API Reference/` e `docs/polymarket/Documentation/`.

## Workflow técnico atual (confirmado no código)
- Workspace com `pnpm`.
- Build backend: `pnpm --filter backend build`.
- Build frontend: `pnpm --filter frontend build`.
- Não assumir suíte de testes ativa sem confirmação no workspace.

## Limites de atuação para agentes
- Não introduzir arquitetura fora do que está no `BLUEPRINT.md` sem aprovação explícita.
- Não criar Docker/compose para deploy final (diretriz de Railway no contexto do projeto).
- Em conflitos entre documentos, priorize: `REGRAS_PROJETO.md` > `AGENT_CONTEXT.md` > `NOVO_CHECK_LIST.md` > `BLUEPRINT.md`.
- Registre mudanças de comportamento/decisão em documentação do projeto ao concluir etapas relevantes.

## Descoberta de convenções existentes
- Busca por arquivos padrão de instrução (`README`, `CLAUDE`, `.cursorrules`, `copilot-instructions`, etc.) não retornou resultados neste workspace.
- Este `AGENTS.md` passa a ser a referência operacional de agentes junto com `REGRAS_PROJETO.md`.

