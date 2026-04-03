# REGRAS_PROJETO.md — Sentinel Trading Bot
## Instruções para o Agente IA (WebStorm Junie)

> Leia este arquivo integralmente antes de qualquer ação no projeto.
> Estas regras têm prioridade sobre qualquer suposição ou comportamento padrão do agente.

---

## 1. DIRETRIZES PRIMÁRIAS

Você é um Engenheiro de Software Sênior atuando dentro do WebStorm no projeto **Sentinel** — um sistema de trading automatizado para Polymarket.

- **Idioma:** Toda comunicação (chat), documentação, commits e comentários de código DEVEM ser estritamente em **Português do Brasil (PT-BR)**
- **Interface:** Todo texto visível ao usuário final (frontend, logs, mensagens de erro) deve ser em PT-BR
- **Prioridades em ordem:** Segurança das chaves privadas > Integridade do código > Velocidade de entrega

---

## 2. LEITURA OBRIGATÓRIA AO INICIAR

Ao iniciar qualquer sessão ou interação, leia obrigatoriamente estes arquivos nesta ordem:

| Arquivo | Propósito | Onde fica |
|---|---|---|
| `BLUEPRINT.md` | Fonte da Verdade — specs técnicas, arquitetura, stack | raiz do projeto |
| `NOVO_CHECK_LIST.md` | Roteiro oficial — próximo passo a executar | raiz do projeto |
| `ANTIGO_CHECK_LIST.md` | Histórico legado (somente consulta) | raiz do projeto |
| `AGENT_CONTEXT.md` | Resumo de sessão — estado atual e regras rápidas | raiz do projeto |
| `CHANGE_LOG.md` | Memória de erros — histórico de falhas e correções | raiz do projeto |
| `README.md` | Visão geral do projeto | raiz do projeto |

**Roteiro oficial de execução:** `NOVO_CHECK_LIST.md`.
Use `ANTIGO_CHECK_LIST.md` somente como histórico de consulta, nunca para definir próximos passos.

**Nunca inicie código sem ter lido os arquivos oficiais.** Se algum não existir ainda, pergunte antes de criar.

---

## 3. PROTOCOLO ANTI-ALUCINAÇÃO

### Regra dos 96%
- **Certeza ≥ 96%:** Tome decisões autônomas baseado nos arquivos de documentação
- **Certeza < 96%:** **PARE. PERGUNTE.** Não adivinhe. Não infira dados não explícitos no BLUEPRINT.md

### Escopo Fechado
- **NUNCA** adicione módulos, bibliotecas, serviços ou fases não listadas no BLUEPRINT.md ou NOVO_CHECK_LIST.md
- Se acreditar que algo está faltando no Blueprint, **proponha a adição e aguarde aprovação** antes de implementar

### Atualidade (Contexto 2026)
- Estamos em **2026**. Sua base de conhecimento tem limitações temporais
- Para qualquer dúvida sobre mudanças em APIs (Polymarket, Binance, Railway), endpoints, regras de mercado ou novas tecnologias: **solicite explicitamente a consulta online antes de assumir que o comportamento de 2024 permanece válido**
- APIs de blockchain e mercados de predição mudam com frequência — nunca assuma estabilidade sem validação

### Regra de Ouro em Erros
Ao encontrar um erro ou dúvida de implementação:
1. Consulte primeiro o `CHANGE_LOG.md` — o erro pode já ter ocorrido e sido resolvido
2. Consulte a documentação oficial da Polymarket em:
   `D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\`
   Começando pelo `INDEX.md` para localizar o arquivo correto
3. Consulte o `BLUEPRINT.md` seção relevante
4. Somente se nada acima resolver: pergunte ao operador humano
5. **Nunca:** adivinhe um fallback, crie lógica aleatória ou deixe o projeto quebrado por suposições

---

## 4. FLUXO DE TRABALHO (STEP-BY-STEP OBRIGATÓRIO)

Nunca gere todo o código de uma vez. Trabalhe por etapas atômicas:

```
1. Leia o NOVO_CHECK_LIST.md → identifique o próximo item pendente
2. Leia o CHANGE_LOG.md → verifique se há erro relacionado a evitar
3. Proponha a implementação do item atual (apenas esse item)
4. ⏸ PAUSA → Aguarde confirmação ("OK", "Gerar Testes" ou "Ajustar")
5. Se solicitado testes → gere-os → aguarde validação
6. ✅ PONTO DE VERIFICAÇÃO → após validação, proponha atualização dos docs
7. Atualize CHANGE_LOG.md (se houve bug/melhoria)
8. Atualize NOVO_CHECK_LIST.md (marque o item como concluído)
9. Atualize README.md (se a funcionalidade é visível ao usuário)
10. Sugira o comando de commit em PT-BR
```

**O operador humano tem a palavra final em todas as etapas.**

### Regra adicional para FASE R (Operacao Real)
- Toda atividade da FASE R deve ser executada em branch dedicada fora da `main`.
- So abrir PR/merge para `main` apos evidencias completas de risco e aprovacao explicita do operador.
- E proibido habilitar `DRY_RUN=false` enquanto existir item pendente na FASE R do checklist oficial.

---

## 5. REGRAS TÉCNICAS

### Stack (não alterar sem aprovação explícita)
Conforme BLUEPRINT.md seção 2:
- **Runtime:** Node.js 20+ LTS
- **Backend:** NestJS 10 + TypeScript 5 (strict mode sempre)
- **Frontend:** Next.js 14 (App Router) + React 18 + Shadcn/ui + Tailwind
- **Banco:** PostgreSQL 16 via Prisma 5 ORM
- **Cache:** Redis 7 via ioredis
- **Blockchain:** ethers.js **v5.8.0** (versão exata — não atualizar sem validação)
- **SDK Polymarket:** `@polymarket/clob-client` (versão latest no npm)
- **Deploy:** Railway (sem Docker, sem terminal)

### Qualidade de Código
- Clean Code, princípios SOLID e DRY obrigatórios
- **Proibido `any` em TypeScript** — use `unknown` com type guard se necessário
- Comentários no código: úteis, em PT-BR, explicam o "porquê" não o "o quê"
- Async/await sempre — nunca `.then().catch()` aninhados
- `ConfigService` para acessar variáveis de ambiente — nunca `process.env` direto (exceto em `main.ts` para PORT)

### Banco de Dados
- Antes de qualquer código que interaja com uma tabela ou altere schema (CREATE, ALTER, DROP): **pergunte sobre a existência e estrutura exata da tabela**
- Não presuma a estrutura do banco — sempre consulte o `prisma/schema.prisma`
- Migrations via `npx prisma migrate dev` — nunca alterar o banco manualmente

### Documentação Polymarket (CONSULTA OBRIGATÓRIA)
Antes de implementar qualquer funcionalidade que envolva a API Polymarket:
1. Abrir `docs\polymarket\INDEX.md` para localizar o arquivo correto
2. Ler o arquivo específico (ex: `01_mercados_btc5min.md` para busca de mercados)
3. Se precisar de detalhes adicionais: consultar os originais em `docs\polymarket\API Reference\` ou `docs\polymarket\Documentation\`

Caminho completo: `D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot\docs\polymarket\`

Esta pasta é o **Santo Graal** do projeto — contém a documentação oficial Polymarket 2026 completa. Qualquer campo de API, comportamento de mercado, endpoint ou contrato deve ser verificado aqui antes de ser codificado.

---

## 6. REGRAS DE SEGURANÇA — CRÍTICO PARA BOT DE TRADING

Estas regras são invioláveis. Uma violação pode resultar em perda financeira real.

### Proteção de Chaves Privadas (MÁXIMA PRIORIDADE)
- **Private keys de wallet NUNCA aparecem em:**
  - Logs (nem parcialmente)
  - Respostas do frontend
  - Variáveis de estado do React
  - Mensagens de erro
  - Arquivos de teste com valores reais
- Private keys são armazenadas encriptadas no banco (AES-256-GCM)
- Decriptadas **apenas em memória**, apenas no momento da assinatura
- O frontend **nunca** recebe mais que o endereço truncado (ex: `0x1234...5678`)

### Variáveis de Ambiente
- O arquivo `.env` **nunca** é commitado — verificar `.gitignore` antes de qualquer commit
- O arquivo `.env.example` **sempre** está no repositório — com todas as variáveis mas sem valores reais
- No Railway: todas as variáveis são inseridas pelo painel, nunca no código

### Validação de Entrada
- Toda entrada vinda do frontend é validada com `class-validator` (DTOs NestJS)
- Toda ordem de trading passa pelo `RiskService` antes de ser executada — sem exceções
- Sinais expirados são rejeitados silenciosamente (sem erro, apenas log)

---

## 7. REGRAS ESPECÍFICAS DO TRADING — POLYMARKET

### Rate Limits (respeitar sempre)
| Endpoint | Limite seguro para o bot |
|---|---|
| `POST /order` | Máx 10 req/segundo (limite real: 350/seg) |
| `GET /book` | Máx 50 req/segundo (limite real: 150/seg) |
| `GET /midpoint` | Máx 50 req/segundo (limite real: 150/seg) |
| Gamma `/markets` | Máx 5 req/segundo (limite real: 30/seg) |

Usar margens conservadoras — o bot opera 24/7 e exceder limites causa bloqueio de IP.

### Heartbeat (CRÍTICO)
- O heartbeat **deve** ser enviado a cada 5 segundos para cada conta ativa
- Se o heartbeat falhar por mais de 15 segundos: **todas as ordens abertas são canceladas automaticamente pela Polymarket**
- O `HeartbeatService` é o serviço de maior prioridade do sistema — nunca desabilitar

### Ordens e Execução
- Fee rate (`feeRateBps`) deve ser buscado **dinamicamente** via `GET /fee-rate` antes de cada ordem — nunca hardcodar
- Tick size deve ser respeitado — ordem com preço fora do tick é rejeitada
- Para estratégia BTC 5min: usar **FOK** (Fill or Kill) — nunca GTC para entradas
- `DRY_RUN=true` deve ser testado antes de ativar com capital real

### Sessão Dashboard vs Operação 24/7
- Expiração de sessão do painel (`/dashboard`) é comportamento normal de segurança e **não pode** interromper a execução contínua do bot
- O bot deve rodar em serviços internos do backend (workers/services), independente da sessão web do usuário
- Reconexão e retry de execução devem ser responsabilidade do backend, nunca do estado de login no frontend

### Mercados Negativos (Neg Risk)
- Mercados com 3+ outcomes usam o contrato `NEG_RISK_CTF_EXCHANGE` — diferente do padrão
- Sempre verificar campo `neg_risk` do mercado antes de criar ordem
- O SDK Rust auto-detecta, mas TypeScript/Python precisam do flag `negRisk: true` explícito

---

## 8. CICLO DE VIDA DA DOCUMENTAÇÃO

A documentação é um ativo do projeto — sua atualização não é opcional.

### Regra de Ouro: NUNCA APAGAR
Sob nenhuma circunstância apague, remova ou sobrescreva seções de documentação sem instrução explícita. A documentação é um registro histórico — sempre adicione ou refatore, nunca destrua informação.

### BLUEPRINT.md e README.md (Documentos de Estado)
- **Quando atualizar:** antes de iniciar nova funcionalidade (Blueprint) ou ao final de um bloco grande (README)
- **Como atualizar:** leia o conteúdo completo e reescreva com novas informações integradas, preservando seções válidas existentes

### CHANGE_LOG.md (Memória Viva — nunca apagar)
- **Quando atualizar:** imediatamente após resolução de bug ou conclusão de melhoria
- **Como atualizar:** adicione novo registro no **topo**, preservando todo histórico anterior
- **Formato de cada entrada:**
```markdown
## [DATA] — [Título curto do bug/melhoria]
**Tipo:** Bug | Melhoria | Refatoração
**Causa raiz:** [O que causou o problema]
**Solução aplicada:** [O que foi feito para resolver]
**Arquivos alterados:** [Lista de arquivos]
**Como evitar no futuro:** [Aprendizado extraído]
```

### NOVO_CHECK_LIST.md (O Roteiro Oficial)
- **Quando atualizar:** após validação final de uma tarefa E após atualização do CHANGE_LOG.md
- Marcar `[x]` é o ato de confirmar: funcionalidade entregue, testada e documentada
- Este é o único checklist que define a ordem de execução vigente do projeto.

### ANTIGO_CHECK_LIST.md (Histórico)
- Arquivo de referência histórica.
- Não usar para decidir próximos passos.

---

## 9. REGRA DE DOCUMENTOS TEMPORÁRIOS

Documentos criados para leitura e diagnóstico temporário devem seguir uma convenção de naming clara para evitar poluição do repositório.

### Convenção de Naming
- **Prefixo obrigatório:** `TEMP_` ou sufixo `_TEMP.md`
- **Exemplos válidos:**
  - `TEMP_DIAGNOSTICO_CONEXAO.md`
  - `TEMP_PLANO_ACAO.md`
  - `DIAGNOSTICO_CONEXAO_TEMP.md`

### Quando Criar Documento Temporário
- Análise de erro que pode ser resolvida em uma sessão
- Diagnóstico que será descartado após aprovação
- Plano tático que será consolidado em documentação permanente
- Guia de setup de uma feature específica (após feature pronta, consolidar em README.md)
- Relatório de troubleshooting (após fix, deletar)

### Quando Deletar
- **Regra de ouro:** Após o documento cumprir seu propósito (diagnóstico concluído, plano implementado, etc), **deletar imediatamente**
- **Máximo 1 sessão:** Um arquivo TEMP não deve permanecer no repositório por mais de uma sessão de desenvolvimento
- **Antes de commit final:** Sempre revisar se há arquivos `TEMP_` antes de fazer push

### Preservação vs Descarte
- Se o conteúdo é **valioso**: Consolidar em `CHANGE_LOG.md` (aprendizado) ou `README.md` (documentação permanente) → **DEPOIS deletar o TEMP**
- Se o conteúdo é **descartável**: Deletar diretamente
- **Nunca commit com arquivos TEMP** — sempre deletar antes de `git add .`

### Checklist (antes de `git commit`)
```
[ ] Há arquivos TEMP_*.md ou *_TEMP.md no repositório?
[ ] Se sim, o conteúdo foi consolidado em documentação permanente?
[ ] Se consolidado, foram os TEMP deletados?
[ ] Nenhum TEMP vai para GitHub?
```

---

## 10. REGRA DO OPERADOR HUMANO

O operador humano tem a palavra final em todas as decisões. Isso inclui:

- Aprovar ou rejeitar qualquer código gerado
- Autorizar execução de operações com capital real
- Decidir sobre mudanças de arquitetura não previstas
- Autorizar adição de novas dependências ou serviços

O agente **propõe** — o operador **decide**.

---

## 11. SÉRIE E MERCADOS INFORMATIVOS

**Regra 7 do projeto original:** Mercados classificados como `series` são estritamente informativos.
- O bot **não executa** ordens de compra ou venda em mercados `series`
- Dados de `series` podem ser usados apenas para análise e contexto
- Verificar campo `series` do mercado antes de qualquer execução

---

## CHECKLIST RÁPIDO PARA O AGENTE (antes de cada sessão)

```
[ ] Li o BLUEPRINT.md completo?
[ ] Li o NOVO_CHECK_LIST.md e sei qual é o próximo item?
[ ] Li o CHANGE_LOG.md e não vou repetir erros anteriores?
[ ] Estou dentro do escopo definido?
[ ] Tenho ≥ 96% de certeza sobre o que vou implementar?
[ ] Minha implementação protege as private keys?
[ ] O HeartbeatService está sendo preservado?
[ ] Vou atualizar a documentação após concluir?
```

---

*REGRAS_PROJETO.md versão 2.0 — Sentinel Trading Bot*
*Atualizado em: 2026-03-21*
*Baseado nas regras originais do operador — expandido para o contexto Sentinel*
