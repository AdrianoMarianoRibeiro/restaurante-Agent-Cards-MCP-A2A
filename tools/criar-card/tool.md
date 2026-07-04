# Criar Card

## Nome
Criar Card (`criar-card`)

## Objetivo
Criar uma nova tarefa (card) no quadro Kanban do restaurante, representando uma unidade de trabalho como um novo pedido, uma solicitação de reposição de estoque ou uma tarefa operacional.

## Quando usar
- Quando um novo pedido é recebido e precisa ser rastreado no fluxo operacional.
- Quando o agente identifica uma tarefa de cozinha, salão ou logística que deve entrar na fila.
- Quando é necessário abrir uma solicitação interna (ex.: reposição de insumo, limpeza, manutenção).

## Agentes que usam
- `agente-atendimento`
- `agente-gerente`
- `agente-cozinha`

## MCP/Method subjacente
- MCP: `kanban-mcp`
- Método: `createCard`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `board_id` | string | Sim | Identificador do quadro Kanban (ex.: `cozinha`, `salao`, `delivery`). |
| `title` | string | Sim | Título curto e descritivo do card. |
| `description` | string | Não | Detalhamento da tarefa ou observações do pedido. |
| `column_id` | string | Não | Coluna inicial onde o card será criado. Padrão: `a-fazer`. |
| `priority` | string | Não | Prioridade do card: `baixa`, `media`, `alta`, `urgente`. Padrão: `media`. |
| `assignee` | string | Não | Identificador do responsável (colaborador ou agente). |
| `due_at` | string (ISO 8601) | Não | Prazo estimado de conclusão. |
| `labels` | array<string> | Não | Etiquetas para categorização (ex.: `delivery`, `mesa-12`). |
| `order_ref` | string | Não | Referência ao pedido de origem, se aplicável. |

## Retorno
Objeto com o card criado:
- `card_id` (string): identificador único do card gerado.
- `board_id` (string): quadro onde foi criado.
- `column_id` (string): coluna atual.
- `title` (string): título persistido.
- `priority` (string): prioridade efetiva.
- `created_at` (string ISO 8601): data/hora de criação.
- `status` (string): estado do card.

## Erros possíveis
- `BOARD_NOT_FOUND`: o `board_id` informado não existe.
- `COLUMN_NOT_FOUND`: a `column_id` informada não pertence ao quadro.
- `VALIDATION_ERROR`: parâmetros obrigatórios ausentes ou inválidos.
- `KANBAN_UNAVAILABLE`: serviço Kanban indisponível (transitório).

## Permissões necessárias
- `kanban:card:write`
- `kanban:board:read`

## Exemplos

### Exemplo 1 — Criar card de novo pedido de delivery
Input:
```json
{
  "board_id": "delivery",
  "title": "Pedido #4821 - Combo Família",
  "description": "2x pizza grande, 1x refrigerante 2L. Cliente Ana.",
  "priority": "alta",
  "labels": ["delivery", "combo"],
  "order_ref": "PED-4821"
}
```
Output:
```json
{
  "card_id": "CARD-9f3a2",
  "board_id": "delivery",
  "column_id": "a-fazer",
  "title": "Pedido #4821 - Combo Família",
  "priority": "alta",
  "created_at": "2026-07-03T18:42:10Z",
  "status": "aberto"
}
```

### Exemplo 2 — Criar tarefa de reposição de estoque
Input:
```json
{
  "board_id": "cozinha",
  "title": "Repor mussarela",
  "description": "Saldo abaixo do mínimo. Solicitar 10kg ao fornecedor.",
  "column_id": "a-fazer",
  "priority": "urgente",
  "assignee": "estoquista-01"
}
```
Output:
```json
{
  "card_id": "CARD-1b77c",
  "board_id": "cozinha",
  "column_id": "a-fazer",
  "title": "Repor mussarela",
  "priority": "urgente",
  "created_at": "2026-07-03T18:45:00Z",
  "status": "aberto"
}
```
