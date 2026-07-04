# 📄 Resumo — o que cada peça faz

Referência rápida do sistema. Detalhes completos nas specs (`agents/`, `mcp/`, `tools/`, `a2a/`, `kanban/`).

---

## 👥 Agentes (11)

| Agente | O que faz | MCPs que usa |
|--------|-----------|--------------|
| 🧭 **Coordenador** | Analisa o card, **classifica** por especialidade, **delega via A2A** e **valida** a conclusão. É o único orquestrador. | kanban, notification |
| 👨‍🍳 **Cozinheiro** | Prepara os pratos do cardápio conforme os pedidos. | kitchen-display, restaurant-db, inventory |
| 🔪 **Auxiliar de Cozinha** | Faz *mise en place*, higieniza e apoia o cozinheiro. | kitchen-display, inventory |
| 🍽️ **Garçom** | Atende mesas, anota pedidos e serve os clientes. | restaurant-db, kitchen-display, notification |
| 💳 **Caixa** | Fecha contas, registra pagamentos e emite comprovantes. | payment, financial, restaurant-db |
| 📦 **Estoquista** | Controla estoque, confere entradas e dá baixa no consumo. | inventory, restaurant-db |
| 🛒 **Compras** | Cota e compra insumos junto a fornecedores. | inventory, financial, whatsapp |
| 🧹 **Limpeza** | Higieniza salão, cozinha e banheiros conforme protocolo. | notification |
| 🛵 **Delivery** | Despacha e acompanha entregas ao cliente. | delivery, whatsapp, restaurant-db |
| 📊 **Financeiro** | Consolida receitas/despesas, fluxo de caixa e relatórios. | financial, payment |
| 🗓️ **RH / Escala** | Monta escalas de turno e gere folgas da equipe. | calendar, notification |

---

## 🔌 MCPs (10) — servidores de dados/ações

| MCP | O que faz | Principais métodos |
|-----|-----------|--------------------|
| **Restaurant DB** | Cardápio, mesas, pedidos e clientes. | getMenu, getTable, getOrder, saveOrder |
| **Kanban** | Cria, move e atualiza os cards do quadro. | createCard, moveCard, updateCard, getCard |
| **Notification** | Envia avisos internos e broadcasts à equipe. | notify, broadcast |
| **Inventory** | Consulta, reserva, consome e repõe estoque. | checkStock, reserve, consume, restock |
| **Payment** | Cobra, estorna e consulta saldo. | charge, refund, getBalance |
| **Kitchen Display** | Manda e atualiza tickets nas estações da cozinha. | pushTicket, updateTicket, bump |
| **WhatsApp** | Envia mensagens e templates ao cliente. | sendMessage, sendTemplate |
| **Calendar** | Cria e lista eventos/turnos (escalas). | createEvent, listEvents |
| **Delivery** | Despacha entregas, rastreia motoboy e cota frete. | dispatch, trackDriver, quote |
| **Financial** | Lança entradas, gera relatórios e fecha caixa. | postEntry, getReport, closeCashier |

---

## 🛠️ Tools (10) — ações que os agentes disparam

| Tool | O que faz | MCP.método |
|------|-----------|------------|
| **Criar Card** | Cria uma nova tarefa no Kanban. | kanban.createCard |
| **Atualizar Card** | Altera campos de um card existente. | kanban.updateCard |
| **Mover Card** | Move o card entre colunas. | kanban.moveCard |
| **Consultar Estoque** | Verifica o saldo de um insumo. | inventory.checkStock |
| **Emitir Pedido** | Registra um pedido/ordem. | restaurant-db.saveOrder |
| **Enviar WhatsApp** | Manda mensagem ao cliente. | whatsapp.sendMessage |
| **Imprimir Pedido** | Envia o ticket para a cozinha. | kitchen-display.pushTicket |
| **Consultar Financeiro** | Puxa um relatório financeiro. | financial.getReport |
| **Registrar Pagamento** | Cobra e registra o pagamento. | payment.charge |
| **Atualizar Status** | Atualiza o status/coluna do card. | kanban.moveCard |

---

## 🔁 A2A — mensagens entre agentes

| Tipo | Direção | Significado |
|------|---------|-------------|
| `task.assigned` | Coordenador → especialista | "Execute esta tarefa." |
| `task.accepted` | especialista → Coordenador | "Aceitei, iniciando." |
| `task.completed` | especialista → Coordenador | "Terminei, aqui está o resultado." |
| `task.failed` | especialista → Coordenador | "Falhei" (dispara reatribuição). |

**Estados da mensagem:** `SENT → DELIVERED → ACKED` (sucesso) · `RETRYING` (falha transitória, até 2 retentativas) · `DEAD_LETTER` (esgotou → Coordenador cancela o card).

---

## 📋 Kanban — colunas

| Coluna | Significado |
|--------|-------------|
| **Backlog** | Card recém-criado pelo cliente. |
| **A Fazer** | Classificado e delegado a um especialista. |
| **Em Análise** | Coordenador analisando/classificando. |
| **Em Execução** | Especialista executando a tarefa. |
| **Aguardando** | Concluído pelo especialista, aguardando validação. |
| **Concluído** | Validado e finalizado pelo Coordenador. |
| **Cancelado** | Falha, dead-letter ou sem especialista apto. |

Cada movimentação registra: **agente responsável · horário · duração · motivo · eventos gerados**.

---

## 🧭 Fluxo em 1 linha

`Cliente cria card → Coordenador analisa e classifica (IA/keyword) → delega via A2A → especialista executa (LLM + MCPs) → atualiza Kanban → avisa Coordenador → Coordenador valida → Concluído.`

---

## 🖥️ App / API (o que roda)

| Peça | O que faz |
|------|-----------|
| `app/backend/server.js` | Motor nativo: Kanban, Event Bus, barramento A2A, MCPs mock, SSE e API HTTP. |
| `app/backend/graph.js` | Motor **LangGraph**: `StateGraph` (coordenador → condicional → especialistas → validação) com LangChain `ChatOpenAI`. |
| `app/backend/registry.js` | Catálogo executável de agentes, MCPs, tools e colunas (derivado das specs). |
| `app/backend/llm.js` | Cliente LLM (DeepSeek/OpenAI-compatível) usado pelo motor nativo. |
| `app/frontend/index.html` | Quadro Kanban em tempo real (SSE): criação de card, toggle de motor, aba do grafo, efeitos visuais e modal de resultado. |

**Dois motores de orquestração** (toggle **⚙️ Motor** no topo): **LangGraph** (StateGraph real, padrão com chave LLM) e **Nativo** (event-driven zero-dep, com A2A retry/dead-letter). Ambos geram os mesmos eventos observáveis.

| Rota | Faz |
|------|-----|
| `GET /` | Interface do Kanban |
| `GET /api/stream` | Stream SSE de eventos (cards, A2A, MCP, thinking, logs) |
| `POST /api/cards` | Cria e executa um card |
| `GET /api/cards` · `/api/cards/:id` | Lista / detalha cards |
| `POST /api/mode` | Liga/desliga execução por IA |
| `POST /api/seed` | Cria 5 cards de exemplo |
| `POST /api/reset` | Limpa o quadro, históricos e métricas |
| `GET /api/observability` | Métricas, logs, spans, A2A, DLQ e chamadas MCP |
