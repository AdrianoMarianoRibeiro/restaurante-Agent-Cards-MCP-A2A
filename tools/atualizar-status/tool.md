# Atualizar Status

## Nome
Atualizar Status (`atualizar-status`)

## Objetivo
Atualizar o status de um card movendo-o para a coluna correspondente ao novo estado do fluxo (ex.: `em-preparo`, `pronto`, `entregue`, `cancelado`), refletindo o andamento operacional do pedido.

## Quando usar
- Quando o estado de um pedido muda e deve ser sincronizado no Kanban.
- Ao concluir, cancelar ou avançar uma etapa de um pedido.
- Como ação de alto nível orientada a status, quando o agente raciocina em termos de estado e não de coluna bruta.

## Agentes que usam
- `agente-cozinha`
- `agente-atendimento`
- `agente-gerente`

## MCP/Method subjacente
- MCP: `kanban-mcp`
- Método: `moveCard`

> Observação: esta tool é uma abstração orientada a status sobre `moveCard`. O `status` informado é mapeado para a coluna correspondente do quadro antes da movimentação.

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `card_id` | string | Sim | Identificador do card. |
| `status` | string | Sim | Novo status: `aberto`, `em-preparo`, `pronto`, `em-entrega`, `entregue`, `cancelado`. |
| `reason` | string | Não | Motivo da mudança (obrigatório para `cancelado`). |
| `changed_by` | string | Não | Identificador de quem alterou o status. |

## Retorno
Objeto com o resultado da atualização:
- `card_id` (string): identificador do card.
- `previous_status` (string): status anterior.
- `status` (string): novo status aplicado.
- `to_column_id` (string): coluna resultante do mapeamento.
- `changed_at` (string ISO 8601): data/hora da mudança.

## Erros possíveis
- `CARD_NOT_FOUND`: o `card_id` informado não existe.
- `INVALID_STATUS`: status desconhecido ou não mapeável a uma coluna.
- `INVALID_TRANSITION`: transição de status não permitida pelo fluxo.
- `REASON_REQUIRED`: motivo obrigatório ausente (ex.: cancelamento).
- `KANBAN_UNAVAILABLE`: serviço Kanban indisponível (transitório).

## Permissões necessárias
- `kanban:card:move`

## Exemplos

### Exemplo 1 — Marcar pedido como pronto
Input:
```json
{
  "card_id": "CARD-9f3a2",
  "status": "pronto",
  "changed_by": "pizzaiolo-02"
}
```
Output:
```json
{
  "card_id": "CARD-9f3a2",
  "previous_status": "em-preparo",
  "status": "pronto",
  "to_column_id": "pronto",
  "changed_at": "2026-07-03T19:35:00Z"
}
```

### Exemplo 2 — Cancelar pedido com motivo
Input:
```json
{
  "card_id": "CARD-1b77c",
  "status": "cancelado",
  "reason": "Cliente desistiu do pedido",
  "changed_by": "agente-atendimento"
}
```
Output:
```json
{
  "card_id": "CARD-1b77c",
  "previous_status": "aberto",
  "status": "cancelado",
  "to_column_id": "cancelado",
  "changed_at": "2026-07-03T19:36:20Z"
}
```
