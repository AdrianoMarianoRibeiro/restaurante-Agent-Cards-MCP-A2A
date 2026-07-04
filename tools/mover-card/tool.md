# Mover Card

## Nome
Mover Card (`mover-card`)

## Objetivo
Mover um card entre colunas do quadro Kanban, refletindo o avanço do trabalho no fluxo operacional (ex.: `a-fazer` → `em-preparo` → `pronto` → `entregue`).

## Quando usar
- Quando um pedido avança de etapa no fluxo de produção.
- Quando uma tarefa é concluída e deve ir para a coluna final.
- Quando é preciso reordenar um card dentro de uma coluna por prioridade.

## Agentes que usam
- `agente-cozinha`
- `agente-atendimento`
- `agente-gerente`

## MCP/Method subjacente
- MCP: `kanban-mcp`
- Método: `moveCard`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `card_id` | string | Sim | Identificador do card a ser movido. |
| `to_column_id` | string | Sim | Coluna de destino (ex.: `em-preparo`, `pronto`, `entregue`). |
| `position` | integer | Não | Posição dentro da coluna de destino (0 = topo). |
| `reason` | string | Não | Motivo/observação da movimentação (auditoria). |
| `moved_by` | string | Não | Identificador de quem realizou a movimentação. |

## Retorno
Objeto com o resultado da movimentação:
- `card_id` (string): identificador do card.
- `from_column_id` (string): coluna de origem.
- `to_column_id` (string): coluna de destino.
- `position` (integer): posição final na coluna.
- `moved_at` (string ISO 8601): data/hora da movimentação.

## Erros possíveis
- `CARD_NOT_FOUND`: o `card_id` informado não existe.
- `COLUMN_NOT_FOUND`: a `to_column_id` não pertence ao quadro do card.
- `INVALID_TRANSITION`: transição de coluna não permitida pelo fluxo configurado.
- `KANBAN_UNAVAILABLE`: serviço Kanban indisponível (transitório).

## Permissões necessárias
- `kanban:card:move`

## Exemplos

### Exemplo 1 — Avançar pedido para preparo
Input:
```json
{
  "card_id": "CARD-9f3a2",
  "to_column_id": "em-preparo",
  "moved_by": "pizzaiolo-02"
}
```
Output:
```json
{
  "card_id": "CARD-9f3a2",
  "from_column_id": "a-fazer",
  "to_column_id": "em-preparo",
  "position": 0,
  "moved_at": "2026-07-03T18:55:40Z"
}
```

### Exemplo 2 — Marcar pedido como pronto em posição específica
Input:
```json
{
  "card_id": "CARD-9f3a2",
  "to_column_id": "pronto",
  "position": 1,
  "reason": "Finalizado, aguardando entregador"
}
```
Output:
```json
{
  "card_id": "CARD-9f3a2",
  "from_column_id": "em-preparo",
  "to_column_id": "pronto",
  "position": 1,
  "moved_at": "2026-07-03T19:10:12Z"
}
```
