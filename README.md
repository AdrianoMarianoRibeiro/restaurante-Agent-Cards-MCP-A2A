# 🍽️ Restaurante Multiagente — Agent Cards · MCP · A2A

Sistema de **gerenciamento de equipe de restaurante** com múltiplos agentes de IA,
projetado com **Spec-Based Development**. Um **Coordenador** analisa cards de um
**Kanban**, classifica cada tarefa por especialidade e a **delega via A2A** ao
especialista adequado, que executa a tarefa usando **tools** sobre **servidores MCP**.

> As **specs são a fonte de verdade**. A aplicação em [`app/`](app/) é a projeção
> executável dessas specs — pensada para ser (re)gerada por agentes de IA.

---

## ▶️ Executar / Testar

```bash
cd app/backend && PORT=7070 node server.js
# ou, na raiz:  npm run dev
```

**URL de execução:** **http://localhost:7070**

Na interface: escreva um título de tarefa (ex.: *"Fechar conta e registrar pagamento
pix da mesa 3"*) → **Criar card**. Assista o card percorrer o Kanban em tempo real
(SSE), a classificação do Coordenador, as mensagens A2A (com estados/retry/dead-letter)
e as chamadas MCP nas abas laterais. O botão **Popular exemplos** dispara 5 cards
variados que caem em especialistas diferentes.

Sem dependências externas, sem build, sem chaves de API (agentes determinísticos,
com caminho de upgrade para LLM real descrito nas specs).

---

## 🧭 Fluxo do sistema

```
Cliente cria card → Coordenador recebe → Analisa (classify) → Seleciona especialista
→ Especialista executa (MCP) → Atualiza Kanban → Notifica Coordenador (A2A)
→ Coordenador valida → Finaliza (card.done + métricas + auditoria)
```

Detalhes e 7 diagramas Mermaid em [`diagrams/diagrams.md`](diagrams/diagrams.md):
Arquitetura Geral · Fluxo dos Agentes · Comunicação A2A · Fluxo MCP · Fluxo Kanban ·
Estados do Card · Fluxo de Aprovação.

---

## 👥 Agentes (11)

| Agente | Papel | Especialidade (exemplos de match) |
|--------|-------|-----------------------------------|
| 🧭 Coordenador | orquestrador | classifica e delega via A2A; valida conclusão |
| 👨‍🍳 Cozinheiro | especialista | prato, cozinhar, receita, menu |
| 🔪 Auxiliar de Cozinha | especialista | mise en place, cortar, higienizar, pré-preparo |
| 🍽️ Garçom | especialista | mesa, atender, servir, comanda |
| 💳 Caixa | especialista | pagamento, conta, pix, recibo |
| 📦 Estoquista | especialista | estoque, inventário, baixa, validade |
| 🛒 Compras | especialista | comprar, cotação, fornecedor |
| 🧹 Limpeza | especialista | limpar, faxina, sanitização |
| 🛵 Delivery | especialista | entrega, motoboy, rota, endereço |
| 📊 Financeiro | especialista | relatório, fluxo de caixa, DRE |
| 🗓️ RH / Escala | especialista | escala, turno, folga, ponto |

Cada agente: `agents/<id>/agent.md` + `agent.spec.yaml`.

## 🔌 MCPs (10)

Restaurant DB · Kanban · Notification · Inventory · Payment · Kitchen Display ·
WhatsApp · Calendar · Delivery · Financial — em `mcp/<id>/` (`mcp.md` + `mcp.spec.yaml`).

## 🛠️ Tools (10)

Criar Card · Atualizar Card · Mover Card · Consultar Estoque · Emitir Pedido ·
Enviar WhatsApp · Imprimir Pedido · Consultar Financeiro · Registrar Pagamento ·
Atualizar Status — em `tools/<id>/` (`tool.md` + `tool.spec.yaml`).

---

## 🔁 Comunicação A2A

Protocolo `a2a/1.0`. Envelope com `id, from, to, type, card_id, trace_id, payload,
state, attempt, max_retries, acked, history[]`.

- **Tipos:** `task.assigned` (coordenador→especialista); `task.accepted` /
  `task.completed` / `task.failed` (especialista→coordenador).
- **Estados:** `SENT → DELIVERED → ACKED`; `RETRYING` em falha transitória;
  `DEAD_LETTER` após exceder `max_retries` (2) → **compensação** (coordenador cancela o card).
- **Garantia:** at-least-once, backoff exponencial, ACK obrigatório, dead-letter queue.

Contratos completos em [`a2a/`](a2a/).

---

## 📋 Kanban

Colunas: **Backlog · A Fazer · Em Análise · Em Execução · Aguardando · Concluído · Cancelado**.
Cada movimentação registra **agente responsável, horário, duração, motivo e eventos gerados**.
Modelo em [`kanban/`](kanban/).

---

## 📈 Observabilidade

Logs estruturados, tracing (um `trace_id` por card), métricas (`GET /api/observability`),
auditoria e três históricos (card, agentes, chamadas MCP). Spec em
[`observability/observability.spec.yaml`](observability/observability.spec.yaml).

---

## 🌐 API HTTP

| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/` | Frontend (Kanban SPA) |
| GET  | `/api/stream` | Stream SSE de eventos (cards, A2A, MCP, logs) |
| GET  | `/api/registry` | Colunas, agentes, MCPs, tools |
| GET  | `/api/cards` | Lista cards |
| POST | `/api/cards` | Cria card `{title, description, priority}` |
| GET  | `/api/cards/:id` | Card + histórico completo |
| GET  | `/api/observability` | Métricas, logs, spans, A2A, DLQ, chamadas MCP |
| POST | `/api/seed` | Cria 5 cards de exemplo |
| POST | `/api/mode` | Liga/desliga execução por IA |
| POST | `/api/engine` | Alterna o motor: `langgraph` ⇄ `builtin` |
| GET  | `/api/graph` | Diagrama Mermaid gerado pelo StateGraph do LangGraph |

---

## 🕸️ Motores de orquestração (LangGraph + nativo)

O fluxo Coordenador → especialista → validação pode ser dirigido por **dois motores intercambiáveis** (toggle **⚙️ Motor** no cabeçalho):

- **LangGraph** (padrão quando há chave LLM) — um **`StateGraph`** real do [`@langchain/langgraph`](app/backend/graph.js): nó *coordenador* (classifica com **LangChain `ChatOpenAI`** + saída estruturada) → **arestas condicionais** para os nós dos especialistas → nó *validação* → `END`. A aba **Grafo** mostra o diagrama Mermaid gerado pelo próprio grafo compilado.
- **Nativo** — motor event-driven zero-dep embutido no `server.js` (com A2A retry/dead-letter completo).

Ambos produzem os mesmos efeitos observáveis (Kanban, A2A, MCP, SSE). O LLM é o DeepSeek (compatível com OpenAI); troque em `app/backend/.env`.

```bash
npm install        # instala @langchain/langgraph, @langchain/openai, @langchain/core, zod
cp app/backend/.env.example app/backend/.env   # e preencha LLM_API_KEY
npm run dev
```

---

## 🗂️ Estrutura do projeto

```
restaurante-Agent-Cards-MCP-A2A/
├── README.md
├── package.json
├── specs/
│   ├── system.spec.yaml          # spec do sistema (arquitetura, fluxo, codegen)
│   └── conventions.md            # convenções de Spec-Based Development
├── agents/                       # 11 agentes × (agent.md + agent.spec.yaml)
│   ├── coordenador/
│   ├── cozinheiro/
│   ├── auxiliar-cozinha/
│   ├── garcom/
│   ├── caixa/
│   ├── estoquista/
│   ├── compras/
│   ├── limpeza/
│   ├── delivery/
│   ├── financeiro/
│   └── rh/
├── mcp/                          # 10 MCPs × (mcp.md + mcp.spec.yaml)
│   ├── restaurant-db-mcp/
│   ├── kanban-mcp/
│   ├── notification-mcp/
│   ├── inventory-mcp/
│   ├── payment-mcp/
│   ├── kitchen-display-mcp/
│   ├── whatsapp-mcp/
│   ├── calendar-mcp/
│   ├── delivery-mcp/
│   └── financial-mcp/
├── tools/                        # 10 tools × (tool.md + tool.spec.yaml)
│   ├── criar-card/
│   ├── atualizar-card/
│   ├── mover-card/
│   ├── consultar-estoque/
│   ├── emitir-pedido/
│   ├── enviar-whatsapp/
│   ├── imprimir-pedido/
│   ├── consultar-financeiro/
│   ├── registrar-pagamento/
│   └── atualizar-status/
├── a2a/
│   ├── a2a-contracts.md          # quem fala com quem, payloads, estados, exemplos
│   ├── a2a.spec.yaml             # protocolo, envelope, retry, dead-letter
│   └── message-schemas.yaml      # json-schema dos payloads
├── kanban/
│   ├── kanban-model.md           # colunas, WIP, ciclo de vida, stateDiagram
│   ├── kanban.spec.yaml          # board, card_schema, transições, eventos
│   └── card.sample.json          # card real com histórico completo
├── observability/
│   └── observability.spec.yaml   # logs, tracing, métricas, auditoria, históricos
├── diagrams/
│   └── diagrams.md               # 7 diagramas Mermaid
└── app/                          # projeção executável das specs (roda de verdade)
    ├── backend/
    │   ├── server.js             # motor nativo: Kanban, Event Bus, A2A, MCP mocks, SSE, API
    │   ├── graph.js              # motor LangGraph: StateGraph + LangChain ChatOpenAI (DeepSeek)
    │   ├── llm.js                # cliente LLM OpenAI-compatível (usado pelo motor nativo)
    │   ├── registry.js           # agentes/MCPs/tools/colunas derivados das specs
    │   └── .env.example          # modelo de configuração da chave LLM (.env é gitignored)
    └── frontend/
        └── index.html            # SPA do Kanban (tempo real via SSE)
```

---

## 🤖 Do spec ao código

A partir destas specs, um agente de IA pode gerar automaticamente: system prompts +
tool bindings dos agentes, stubs de servidores MCP (a partir de `methods`/`schemas`),
wrappers tipados de tools, contratos A2A e o modelo do Kanban. A implementação em
`app/` é a referência dessa geração. Ver [`specs/system.spec.yaml`](specs/system.spec.yaml) › `codegen`.
