# Modelo do Kanban — Sistema Multiagente do Restaurante

Este documento descreve o quadro Kanban usado pelo **coordenador** para gerir o ciclo de vida dos cards (demandas do restaurante) e sua relação com as mensagens A2A trocadas com os agentes especialistas.

---

## 1. O quadro (board)

O quadro representa o fluxo de trabalho de uma demanda desde a entrada (ex.: um pedido de mesa, uma reposição de estoque, um fechamento de caixa) até a conclusão ou cancelamento. Cada demanda é um **card**. O coordenador é o único agente que move cards; os especialistas apenas executam tarefas delegadas via A2A e reportam resultado, o que faz o coordenador mover o card.

### Colunas

| Ordem | id | Nome | WIP | Papel |
|-------|-----|------|-----|-------|
| 1 | `backlog` | Backlog | ∞ | Entrada bruta de demandas ainda não priorizadas |
| 2 | `todo` | A Fazer | ∞ | Prontas para começar (priorizadas e classificadas) |
| 3 | `analysis` | Em Análise | 3 | Classificação/validação e definição de plano |
| 4 | `execution` | Em Execução | 5 | Tarefas delegadas em andamento (A2A ativo) |
| 5 | `waiting` | Aguardando | ∞ | Bloqueadas aguardando dependência externa |
| 6 | `done` | Concluído | ∞ | Finalizadas com sucesso |
| 7 | `cancelled` | Cancelado | ∞ | Canceladas (falha definitiva, dead letter ou critério não atendido) |

> Observação: o fluxo real percorre `backlog → analysis → todo → execution → (waiting) → done`. A coluna `analysis` (Em Análise) é onde o coordenador classifica e valida; ao concluir a validação, o card é priorizado e enviado a `todo` para então entrar em `execution`.

---

## 2. Limites de WIP

- `analysis` (Em Análise): **WIP 3** — evita que o coordenador classifique/valide demandas demais em paralelo.
- `execution` (Em Execução): **WIP 5** — teto de cards com tarefas A2A ativas simultâneas.
- As demais colunas não têm limite (são estados de acumulação/estacionamento).

Quando um WIP está cheio, o coordenador não pode puxar novos cards para a coluna; ele deve primeiro liberar espaço movendo um card adiante.

---

## 3. Critérios de prontidão e conclusão (por coluna)

### backlog — Backlog
- **Ready (para sair):** card tem `title` e `description` mínimos.
- **Done (nesta coluna):** demanda registrada; evento `card.created` emitido.

### analysis — Em Análise (WIP 3)
- **Entry:** puxado do backlog quando há capacidade (< 3).
- **Ready:** `classification` preenchida (categoria/canal) e especialistas-alvo identificados.
- **Done:** critérios validados → evento `card.validated`; segue para `todo`.

### todo — A Fazer
- **Entry:** card validado e priorizado.
- **Done:** há capacidade em `execution` (< 5) para puxá-lo.

### execution — Em Execução (WIP 5)
- **Entry:** coordenador emite `task.assigned` ao(s) especialista(s).
- **Done:** especialista respondeu `task.completed` e o coordenador confirmou (ack). Se houver dependência externa, o card vai para `waiting`.

### waiting — Aguardando
- **Entry:** bloqueio externo (ex.: aguardando `compras` repor insumo, aguardando pagamento).
- **Done:** dependência resolvida; retorna a `execution` ou avança a `done`.

### done — Concluído
- **Entry:** resultado validado; evento `card.done` emitido.
- Estado terminal.

### cancelled — Cancelado
- **Entry:** `task.failed` não recuperável, `DEAD_LETTER` na A2A, ou critério de validação reprovado; evento `card.rejected` emitido.
- Estado terminal.

---

## 4. Campos registrados em cada movimentação

Toda vez que um card muda de coluna, é anexado um registro ao `history[]` do card com:

| Campo | Descrição |
|-------|-----------|
| `from` | Coluna de origem |
| `to` | Coluna de destino |
| `actor` (agente responsável) | Quem realizou o movimento (sempre um papel; normalmente `coordenador`) |
| `at` (horário) | Timestamp ISO 8601 do movimento |
| `duration_ms` (duração) | Tempo que o card permaneceu na coluna de origem |
| `reason` (motivo) | Justificativa da transição |
| `events` (eventos gerados) | Eventos emitidos na transição (ex.: `card.validated`, `task.assigned`) |

---

## 5. Ciclo de vida do card

1. Demanda entra em `backlog` → `card.created`.
2. Coordenador puxa para `analysis`, classifica e valida → `card.validated`.
3. Card priorizado vai para `todo`.
4. Coordenador puxa para `execution` e delega via A2A (`task.assigned`); especialistas respondem `task.accepted`/`task.completed`.
5. Se bloqueado, vai para `waiting`; ao desbloquear, volta a `execution`.
6. Concluído com sucesso → `done` (`card.done`).
7. Falha definitiva / dead letter → `cancelled` (`card.rejected`).

### Diagrama de estados do card (Mermaid)

```mermaid
stateDiagram-v2
    [*] --> backlog: card.created
    backlog --> analysis: puxado (WIP<3)
    analysis --> todo: card.validated
    analysis --> cancelled: validação reprovada (card.rejected)
    todo --> execution: task.assigned (WIP<5)
    execution --> waiting: dependência externa
    waiting --> execution: dependência resolvida
    execution --> done: task.completed + ack (card.done)
    execution --> cancelled: task.failed definitivo / DEAD_LETTER (card.rejected)
    waiting --> cancelled: timeout / bloqueio irreversível (card.rejected)
    done --> [*]
    cancelled --> [*]
```

---

## 6. Relação com o protocolo A2A

- A entrada em `execution` corresponde à emissão de `task.assigned`.
- A saída de `execution` para `done` corresponde a `task.completed` confirmado (ACKED).
- A saída para `cancelled` corresponde a `task.failed` não transitório ou a uma mensagem em `DEAD_LETTER` (compensação do coordenador).
- O `trace_id` do card é o mesmo usado nas mensagens A2A do fluxo, permitindo rastreabilidade ponta a ponta.
