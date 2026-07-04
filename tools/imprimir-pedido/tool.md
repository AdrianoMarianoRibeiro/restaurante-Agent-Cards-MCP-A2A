# Imprimir Pedido

## Nome
Imprimir Pedido (`imprimir-pedido`)

## Objetivo
Enviar um ticket de pedido para o display/impressora da cozinha (KDS), disparando a produção dos itens na estação correta.

## Quando usar
- Assim que um pedido é confirmado e deve entrar em produção.
- Ao reenviar um ticket em caso de falha de impressão.
- Ao direcionar itens para estações específicas (chapa, forno, bar).

## Agentes que usam
- `agente-cozinha`
- `agente-atendimento`

## MCP/Method subjacente
- MCP: `kitchen-display-mcp`
- Método: `pushTicket`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `order_id` | string | Sim | Identificador do pedido a ser produzido. |
| `station` | string | Não | Estação de destino: `chapa`, `forno`, `bar`, `montagem`. Padrão: roteamento automático. |
| `items` | array<object> | Sim | Itens do ticket com `name`, `qty` e `notes` opcional. |
| `priority` | string | Não | Prioridade de produção: `normal`, `alta`. Padrão: `normal`. |
| `order_number` | integer | Não | Número exibível do pedido no ticket. |
| `idempotency_key` | string | Não | Evita impressão duplicada do mesmo ticket. |

## Retorno
Objeto com o resultado da impressão:
- `ticket_id` (string): identificador do ticket gerado.
- `order_id` (string): pedido associado.
- `station` (string): estação para onde foi roteado.
- `status` (string): estado (`impresso`, `enfileirado`).
- `printed_at` (string ISO 8601): data/hora da impressão.

## Erros possíveis
- `ORDER_NOT_FOUND`: pedido inexistente.
- `STATION_OFFLINE`: estação/impressora offline (transitório).
- `EMPTY_TICKET`: nenhum item informado para impressão.
- `KDS_UNAVAILABLE`: serviço de KDS indisponível (transitório).

## Permissões necessárias
- `kds:ticket:push`

## Exemplos

### Exemplo 1 — Enviar ticket ao forno
Input:
```json
{
  "order_id": "ORD-77120",
  "order_number": 4821,
  "station": "forno",
  "items": [
    { "name": "Pizza Calabresa G", "qty": 2, "notes": "Bem assada" }
  ],
  "priority": "alta"
}
```
Output:
```json
{
  "ticket_id": "TKT-5501",
  "order_id": "ORD-77120",
  "station": "forno",
  "status": "impresso",
  "printed_at": "2026-07-03T19:23:00Z"
}
```

### Exemplo 2 — Roteamento automático de bebidas
Input:
```json
{
  "order_id": "ORD-77120",
  "items": [
    { "name": "Refrigerante 2L", "qty": 1 }
  ]
}
```
Output:
```json
{
  "ticket_id": "TKT-5502",
  "order_id": "ORD-77120",
  "station": "bar",
  "status": "enfileirado",
  "printed_at": "2026-07-03T19:23:05Z"
}
```
