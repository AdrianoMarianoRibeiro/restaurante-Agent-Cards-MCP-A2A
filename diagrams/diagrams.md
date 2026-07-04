# Diagramas — Sistema Multiagente do Restaurante

Todos os diagramas em Mermaid. Renderizam no GitHub, VS Code (Markdown Preview Mermaid) e mermaid.live.

---

## 1. Arquitetura Geral

```mermaid
flowchart TB
    subgraph Cliente
        U[👤 Cliente / Operador]
    end
    subgraph UI[Frontend — Kanban SPA]
        BOARD[Quadro Kanban]
        SSE[(SSE /api/stream)]
    end
    subgraph Core[Backend — Motor Multiagente]
        API[HTTP API]
        BUS[[Event Bus]]
        A2A[[Barramento A2A]]
        OBS[Observabilidade\nlogs · traces · métricas · auditoria]
    end
    subgraph Agentes
        CO[🧭 Coordenador]
        SP1[👨‍🍳 Cozinheiro]
        SP2[🍽️ Garçom]
        SP3[💳 Caixa]
        SP4[🛵 Delivery]
        SPX[... 10 especialistas]
    end
    subgraph MCPs[Servidores MCP]
        M1[Kanban MCP]
        M2[Inventory MCP]
        M3[Payment MCP]
        M4[Kitchen Display MCP]
        M5[WhatsApp MCP]
        M6[Delivery MCP]
        M7[Financial MCP]
        M8[Restaurant DB MCP]
    end
    U --> BOARD --> API
    API <--> SSE
    API --> BUS --> CO
    CO <-->|A2A| A2A
    A2A <--> SP1 & SP2 & SP3 & SP4 & SPX
    CO --> M1
    SP1 --> M4 & M2 & M8
    SP3 --> M3 & M7
    SP4 --> M6 & M5
    Core --> OBS
    SSE -.eventos.-> BOARD
```

---

## 2. Fluxo dos Agentes (sequência completa)

```mermaid
sequenceDiagram
    autonumber
    actor C as 👤 Cliente
    participant K as Kanban (MCP)
    participant CO as 🧭 Coordenador
    participant SP as 👨‍🍳 Especialista
    participant M as MCPs
    participant O as Observabilidade

    C->>K: criar card (POST /api/cards)
    K-->>O: log + span(card.created)
    K->>CO: evento card.created
    CO->>K: mover → Em Análise
    CO->>CO: classify() por capability
    CO->>K: mover → A Fazer (delegado)
    CO->>SP: A2A task.assigned
    SP-->>CO: A2A task.accepted (ACK)
    SP->>K: mover → Em Execução
    SP->>M: chamadas MCP (checkStock, charge, ...)
    M-->>SP: resultados
    SP->>K: mover → Aguardando
    SP->>CO: A2A task.completed {result}
    CO->>CO: validar resultado
    CO->>K: mover → Concluído
    CO-->>O: evento card.done + métricas
    K-->>C: atualização via SSE
```

---

## 3. Comunicação A2A (quem fala com quem + estados)

```mermaid
flowchart LR
    CO((🧭 Coordenador))
    CO -- task.assigned --> COZ[👨‍🍳 Cozinheiro]
    CO -- task.assigned --> AUX[🔪 Auxiliar]
    CO -- task.assigned --> GAR[🍽️ Garçom]
    CO -- task.assigned --> CX[💳 Caixa]
    CO -- task.assigned --> EST[📦 Estoquista]
    CO -- task.assigned --> CMP[🛒 Compras]
    CO -- task.assigned --> LMP[🧹 Limpeza]
    CO -- task.assigned --> DEL[🛵 Delivery]
    CO -- task.assigned --> FIN[📊 Financeiro]
    CO -- task.assigned --> RH[🗓️ RH]
    COZ & AUX & GAR & CX & EST & CMP & LMP & DEL & FIN & RH -. task.accepted / completed / failed .-> CO
```

### Estados de uma mensagem A2A

```mermaid
stateDiagram-v2
    [*] --> SENT
    SENT --> DELIVERED: transporte ok
    SENT --> RETRYING: timeout/erro transitório
    RETRYING --> DELIVERED: sucesso na retentativa
    RETRYING --> DEAD_LETTER: excedeu max_retries (2)
    DELIVERED --> ACKED: destino confirma
    ACKED --> [*]
    DEAD_LETTER --> [*]: compensação (coordenador cancela card)
```

---

## 4. Fluxo MCP (chamada de ferramenta → MCP)

```mermaid
sequenceDiagram
    autonumber
    participant SP as Especialista
    participant T as Tool (ex.: registrar-pagamento)
    participant MCP as Payment MCP
    participant EXT as Serviço externo (mock)
    participant O as Observabilidade
    SP->>T: invoke(tool, args)
    T->>T: valida input_schema
    T->>MCP: charge({amount, method})
    MCP->>EXT: transação
    EXT-->>MCP: {paid, receipt}
    MCP-->>T: resultado (output_schema)
    T-->>SP: retorno
    T-->>O: mcp call log + span + métrica mcp_calls
```

---

## 5. Fluxo Kanban (movimentação de card)

```mermaid
flowchart LR
    BL[Backlog] --> AN[Em Análise]
    AN --> TD[A Fazer]
    TD --> EX[Em Execução]
    EX --> WT[Aguardando]
    WT --> DN[Concluído]
    AN -. sem especialista .-> CX2[Cancelado]
    EX -. dead-letter A2A .-> CX2
    WT -. rejeitado na validação .-> TD
```

---

## 6. Estados do Card

```mermaid
stateDiagram-v2
    [*] --> backlog: cliente cria
    backlog --> analysis: coordenador inicia análise
    analysis --> todo: classificado + delegado
    analysis --> cancelled: nenhum especialista apto
    todo --> execution: especialista aceita (A2A)
    execution --> waiting: execução concluída / aguarda insumo
    execution --> cancelled: falha / dead-letter
    waiting --> done: coordenador valida
    waiting --> todo: coordenador rejeita → reatribui
    done --> [*]
    cancelled --> [*]
```

---

## 7. Fluxo de Aprovação (validação do Coordenador)

```mermaid
flowchart TD
    A[Especialista envia task.completed] --> B{Coordenador valida\nresultado?}
    B -- OK --> C[mover → Concluído]
    C --> D[emit card.done + métricas]
    B -- Incompleto --> E[mover → A Fazer]
    E --> F[emit card.rejected/reassign]
    F --> G[nova task.assigned]
    B -- Erro crítico --> H[mover → Cancelado]
    H --> I[emit card.rejected + auditoria]
```
