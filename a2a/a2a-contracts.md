# Contratos A2A — Sistema Multiagente do Restaurante

**Protocolo:** `a2a/1.0`
**Escopo:** Comunicação Agent-to-Agent (A2A) entre o **coordenador** (orquestrador) e os agentes especialistas do restaurante.
**Garantia de entrega:** `at-least-once` (com confirmação/ack e retentativas idempotentes).

---

## 1. Visão geral

O sistema é orquestrado por um único **coordenador**, responsável por receber demandas, criar cards no Kanban, classificá-los e delegar tarefas aos agentes especialistas. Cada especialista executa a tarefa recebida e devolve o resultado (aceite, conclusão ou falha).

As mensagens trafegam em um **envelope A2A** padronizado. Todo envelope enviado do coordenador para um especialista exige confirmação (ack) e pode ser reentregue em caso de falha transitória, até o limite de retentativas. Esgotadas as retentativas, a mensagem vai para a **dead letter queue** e dispara compensação no coordenador (cancelamento do card).

### Agentes participantes

| Papel | Função no restaurante |
|-------|-----------------------|
| `coordenador` | Orquestrador central: cria, classifica, delega, valida e conclui cards |
| `cozinheiro` | Preparo dos pratos principais |
| `auxiliar-cozinha` | Apoio à cozinha (pré-preparo, montagem) |
| `garcom` | Atendimento à mesa, anotação e entrega de pedidos |
| `caixa` | Fechamento de conta, pagamento (pix, cartão, dinheiro) |
| `estoquista` | Controle e baixa de estoque |
| `compras` | Reposição e aquisição de insumos |
| `limpeza` | Higienização de salão, cozinha e utensílios |
| `delivery` | Entrega de pedidos externos |
| `financeiro` | Conciliação, contas a pagar/receber |
| `rh` | Escala, ponto e gestão de pessoas |

---

## 2. Matriz "quem conversa com quem"

O padrão é **estrela**: o coordenador é o hub. Especialistas não conversam diretamente entre si; toda coordenação passa pelo coordenador.

### 2.1 Mensagens coordenador → especialista

| Tipo | De | Para | Ack obrigatório |
|------|----|------|-----------------|
| `task.assigned` | `coordenador` | qualquer especialista | Sim |

### 2.2 Mensagens especialista → coordenador

| Tipo | De | Para | Ack obrigatório |
|------|----|------|-----------------|
| `task.accepted` | especialista | `coordenador` | Sim |
| `task.completed` | especialista | `coordenador` | Sim |
| `task.failed` | especialista | `coordenador` | Sim |

### 2.3 Matriz de delegação típica por classificação de card

| Classificação do card | Especialistas acionados (ordem típica) |
|-----------------------|----------------------------------------|
| Pedido de comida (salão) | `garcom` → `cozinheiro` → `auxiliar-cozinha` → `garcom` → `caixa` |
| Pedido delivery | `cozinheiro` → `auxiliar-cozinha` → `delivery` → `caixa` |
| Reposição de insumo | `estoquista` → `compras` → `estoquista` |
| Higienização | `limpeza` |
| Fechamento de caixa | `caixa` → `financeiro` |
| Gestão de pessoas / escala | `rh` |

### 2.4 Eventos internos do coordenador

Eventos NÃO são mensagens A2A entre agentes; são registros internos emitidos pelo coordenador ao longo do ciclo de vida do card. Eles são anexados ao `history[]` do card no Kanban.

| Evento | Emitido quando |
|--------|----------------|
| `card.created` | Coordenador cria um novo card (entrada em `backlog`) |
| `card.validated` | Coordenador valida a classificação/critérios do card (rumo a `todo`/`execution`) |
| `card.done` | Coordenador conclui o card após `task.completed` bem-sucedido |
| `card.rejected` | Coordenador rejeita/cancela o card (falha, dead letter ou critério não atendido) |

---

## 3. Formato de mensagem — envelope A2A

Todo tráfego A2A usa o mesmo envelope. O `payload` varia conforme o `type`.

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | string (UUID) | Identificador único da mensagem |
| `protocol` | string | Sempre `"a2a/1.0"` |
| `from` | string | Papel do remetente (ex.: `coordenador`) |
| `to` | string | Papel do destinatário (ex.: `cozinheiro`) |
| `type` | enum | `task.assigned` \| `task.accepted` \| `task.completed` \| `task.failed` |
| `card_id` | string | Card do Kanban relacionado |
| `trace_id` | string | Correlaciona todas as mensagens de um mesmo fluxo |
| `payload` | object | Conteúdo específico do tipo (ver seção 4) |
| `state` | enum | Estado de entrega da mensagem (ver seção 6) |
| `attempt` | integer | Número da tentativa atual (0-based; começa em 0) |
| `max_retries` | integer | Limite de retentativas — **2** |
| `ts` | string (ISO 8601) | Timestamp de emissão |
| `acked` | boolean | `true` quando o destinatário confirmou o recebimento |
| `history[]` | array | Trilha de transições de estado da mensagem |

Cada item de `history[]`:

```json
{ "state": "SENT", "at": "2026-07-03T12:00:00-03:00", "detail": "mensagem enviada" }
```

---

## 4. Payloads por tipo de mensagem

### 4.1 `task.assigned` (coordenador → especialista)
```
{
  "task": string,            // descrição da tarefa
  "card_id": string,
  "priority": "low"|"normal"|"high"|"urgent",
  "classification": object,  // categoria/subcategoria do card
  "context": object,         // mesa, itens, valores, endereço etc.
  "deadline": string (ISO 8601),
  "expected_result": string
}
```

### 4.2 `task.accepted` (especialista → coordenador)
```
{
  "card_id": string,
  "accepted_by": string,     // papel do especialista
  "eta_ms": integer,         // estimativa de conclusão em ms
  "note": string
}
```

### 4.3 `task.completed` (especialista → coordenador)
```
{
  "card_id": string,
  "completed_by": string,
  "duration_ms": integer,
  "result": object,          // dados do resultado (ex.: valor, forma de pagamento)
  "artifacts": array         // referências geradas (comanda, nota, comprovante)
}
```

### 4.4 `task.failed` (especialista → coordenador)
```
{
  "card_id": string,
  "failed_by": string,
  "error_code": string,      // ex.: OUT_OF_STOCK, PAYMENT_DECLINED, TIMEOUT
  "error_message": string,
  "transient": boolean,      // true => elegível a retry
  "attempt": integer
}
```

---

## 5. Eventos do coordenador (payloads)

| Evento | Payload resumido |
|--------|------------------|
| `card.created` | `{ card_id, title, classification, createdAt }` |
| `card.validated` | `{ card_id, validated_by:"coordenador", criteria:[...] }` |
| `card.done` | `{ card_id, result, closedAt }` |
| `card.rejected` | `{ card_id, reason, source:"dead_letter"|"validation"|"task.failed" }` |

---

## 6. Estados de entrega da mensagem

### 6.1 Lista de estados

| Estado | Significado |
|--------|-------------|
| `SENT` | Mensagem emitida pelo remetente |
| `DELIVERED` | Entregue ao destinatário (na fila dele) |
| `ACKED` | Destinatário confirmou o recebimento (happy path final) |
| `RETRYING` | Falha transitória detectada; aguardando reentrega (backoff) |
| `RETRY` | Reentrega em curso (nova tentativa disparada) |
| `DEAD_LETTER` | Retentativas esgotadas; mensagem movida à DLQ |

### 6.2 Diagrama de estados (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> SENT
    SENT --> DELIVERED: transporte entrega
    DELIVERED --> ACKED: destinatário confirma (ack)
    ACKED --> [*]

    SENT --> RETRYING: falha transitória / timeout
    DELIVERED --> RETRYING: sem ack no timeout
    RETRYING --> RETRY: backoff expira (attempt < max_retries)
    RETRY --> DELIVERED: reentrega ok
    RETRY --> RETRYING: nova falha transitória

    RETRYING --> DEAD_LETTER: attempt >= max_retries (2)
    DEAD_LETTER --> [*]: coordenador compensa (card.rejected)
```

### 6.3 Fluxo feliz (happy path)

```
SENT → DELIVERED → ACKED
```

### 6.4 Fluxo com retentativa e recuperação

```
SENT → DELIVERED → (timeout) → RETRYING → RETRY → DELIVERED → ACKED
```

### 6.5 Fluxo de dead letter

```
SENT → DELIVERED → RETRYING → RETRY → RETRYING → RETRY → RETRYING → DEAD_LETTER
(attempt 0)                    (1)                 (2)      (>=max_retries=2)
```

---

## 7. Retentativas (retry)

- **Política:** backoff exponencial.
- **Base:** `base_ms = 500`.
- **Fórmula do atraso:** `delay = base_ms * 2^attempt` → 500ms, 1000ms, 2000ms.
- **max_retries:** `2` (ou seja, até 3 tentativas de entrega no total: attempt 0, 1 e 2).
- **Elegibilidade:** somente falhas transitórias (`transient: true`) ou ausência de ack dentro do `timeout_ms`. Falhas de negócio não transitórias (ex.: `PAYMENT_DECLINED`) NÃO são reentregues — viram `task.failed` definitivo.
- **Idempotência:** o `id` da mensagem é preservado entre tentativas; o destinatário deve deduplicar por `id` para respeitar o `at-least-once`.

---

## 8. Timeout

- Cada tipo de mensagem tem `timeout_ms` próprio (ver `a2a.spec.yaml`).
- Se o ack não chegar dentro do `timeout_ms`, a mensagem transita para `RETRYING`.
- `task.assigned` tem timeout maior (o especialista pode demorar a aceitar).

---

## 9. Dead letter

- **Fila:** `a2a.dead_letter`.
- **Gatilho:** `attempt >= max_retries` (2) sem ack.
- **Ao esgotar (`on_exhausted`):** notificar o `coordenador`, que executa **compensação**: emite `card.rejected` e move o card no Kanban para `cancelled`, registrando `reason: "dead_letter"`.
- Toda mensagem em DLQ preserva o `history[]` completo para auditoria.

---

## 10. Confirmação (ack)

- Ack é exigido para todos os tipos (`ack_required: true`).
- O destinatário marca `acked: true` e registra `ACKED` no `history[]`.
- Sem ack no `timeout_ms`, o remetente reenvia (respeitando backoff e max_retries).

---

## 11. Exemplos completos de mensagens (JSON)

### 11.1 `task.assigned` — coordenador delega preparo ao cozinheiro

```json
{
  "id": "8f1c2a9e-4b3d-4c11-9a77-1d2e3f4a5b60",
  "protocol": "a2a/1.0",
  "from": "coordenador",
  "to": "cozinheiro",
  "type": "task.assigned",
  "card_id": "CARD-2026-000482",
  "trace_id": "trace-7c1f9b20",
  "payload": {
    "task": "Preparar 1x Moqueca de Peixe e 1x Arroz de Brócolis para a mesa 7",
    "card_id": "CARD-2026-000482",
    "priority": "high",
    "classification": { "categoria": "pedido", "canal": "salao" },
    "context": {
      "mesa": 7,
      "itens": [
        { "nome": "Moqueca de Peixe", "qtd": 1, "preco": 68.90 },
        { "nome": "Arroz de Brócolis", "qtd": 1, "preco": 18.00 }
      ]
    },
    "deadline": "2026-07-03T12:35:00-03:00",
    "expected_result": "Pratos prontos para retirada pelo garçom"
  },
  "state": "SENT",
  "attempt": 0,
  "max_retries": 2,
  "ts": "2026-07-03T12:05:00-03:00",
  "acked": false,
  "history": [
    { "state": "SENT", "at": "2026-07-03T12:05:00-03:00", "detail": "delegado ao cozinheiro" }
  ]
}
```

### 11.2 `task.completed` — cozinheiro conclui o preparo (com ack)

```json
{
  "id": "b2d47e11-9a01-4f3c-8e22-5c6d7e8f9a01",
  "protocol": "a2a/1.0",
  "from": "cozinheiro",
  "to": "coordenador",
  "type": "task.completed",
  "card_id": "CARD-2026-000482",
  "trace_id": "trace-7c1f9b20",
  "payload": {
    "card_id": "CARD-2026-000482",
    "completed_by": "cozinheiro",
    "duration_ms": 1080000,
    "result": {
      "itens_preparados": ["Moqueca de Peixe", "Arroz de Brócolis"],
      "observacao": "Sem pimenta, conforme pedido"
    },
    "artifacts": ["comanda:CMD-7-000482"]
  },
  "state": "ACKED",
  "attempt": 0,
  "max_retries": 2,
  "ts": "2026-07-03T12:23:00-03:00",
  "acked": true,
  "history": [
    { "state": "SENT", "at": "2026-07-03T12:23:00-03:00", "detail": "conclusão enviada" },
    { "state": "DELIVERED", "at": "2026-07-03T12:23:00-03:00", "detail": "na fila do coordenador" },
    { "state": "ACKED", "at": "2026-07-03T12:23:01-03:00", "detail": "coordenador confirmou" }
  ]
}
```

### 11.3 Caso de dead letter — `task.assigned` ao estoquista sem ack

```json
{
  "id": "c3e58f22-0b12-4a4d-9f33-6d7e8f9a0b12",
  "protocol": "a2a/1.0",
  "from": "coordenador",
  "to": "estoquista",
  "type": "task.assigned",
  "card_id": "CARD-2026-000501",
  "trace_id": "trace-9d2a4c8f",
  "payload": {
    "task": "Dar baixa de 5kg de camarão e sinalizar reposição",
    "card_id": "CARD-2026-000501",
    "priority": "normal",
    "classification": { "categoria": "estoque", "acao": "baixa" },
    "context": { "insumo": "camarão", "qtd_kg": 5 },
    "deadline": "2026-07-03T13:00:00-03:00",
    "expected_result": "Estoque atualizado e alerta de reposição gerado"
  },
  "state": "DEAD_LETTER",
  "attempt": 2,
  "max_retries": 2,
  "ts": "2026-07-03T12:40:00-03:00",
  "acked": false,
  "history": [
    { "state": "SENT",       "at": "2026-07-03T12:40:00-03:00", "detail": "attempt 0" },
    { "state": "DELIVERED",  "at": "2026-07-03T12:40:00-03:00", "detail": "entregue" },
    { "state": "RETRYING",   "at": "2026-07-03T12:40:30-03:00", "detail": "sem ack no timeout" },
    { "state": "RETRY",      "at": "2026-07-03T12:40:30-03:00", "detail": "attempt 1 (backoff 500ms)" },
    { "state": "RETRYING",   "at": "2026-07-03T12:41:00-03:00", "detail": "sem ack no timeout" },
    { "state": "RETRY",      "at": "2026-07-03T12:41:01-03:00", "detail": "attempt 2 (backoff 1000ms)" },
    { "state": "RETRYING",   "at": "2026-07-03T12:41:31-03:00", "detail": "sem ack no timeout" },
    { "state": "DEAD_LETTER", "at": "2026-07-03T12:41:31-03:00", "detail": "attempt >= max_retries; enviado à DLQ" }
  ]
}
```

Ao receber a notificação da DLQ, o coordenador emite o evento `card.rejected` (`reason: "dead_letter"`) e move `CARD-2026-000501` para a coluna `cancelled`.
