# Emitir Pedido

## Nome
Emitir Pedido (`emitir-pedido`)

## Objetivo
Registrar um novo pedido/ordem no banco de dados do restaurante, consolidando itens, cliente, canal de venda e valores para posterior produção, pagamento e entrega.

## Quando usar
- Quando o atendimento fecha um pedido com o cliente (balcão, delivery ou mesa).
- Quando um pedido recebido por outro canal precisa ser persistido no sistema central.

## Agentes que usam
- `agente-atendimento`
- `agente-gerente`

## MCP/Method subjacente
- MCP: `restaurant-db-mcp`
- Método: `saveOrder`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `channel` | string | Sim | Canal do pedido: `balcao`, `delivery`, `mesa`, `whatsapp`. |
| `customer` | object | Sim | Dados do cliente (`name`, `phone`, opcional `document`). |
| `items` | array<object> | Sim | Itens do pedido, cada um com `sku`, `name`, `qty`, `unit_price`. |
| `table_number` | integer | Não | Número da mesa (obrigatório quando `channel=mesa`). |
| `delivery_address` | object | Não | Endereço de entrega (quando `channel=delivery`). |
| `notes` | string | Não | Observações gerais do pedido. |
| `idempotency_key` | string | Não | Chave para evitar duplicidade em reenvios. |

## Retorno
Objeto com o pedido persistido:
- `order_id` (string): identificador único do pedido.
- `order_number` (integer): número sequencial exibível.
- `total_amount` (number): valor total calculado.
- `currency` (string): moeda (ex.: `BRL`).
- `status` (string): estado inicial (ex.: `recebido`).
- `created_at` (string ISO 8601): data/hora de criação.

## Erros possíveis
- `VALIDATION_ERROR`: campos obrigatórios ausentes ou itens inválidos.
- `ITEM_NOT_FOUND`: um `sku` informado não existe no cardápio.
- `DUPLICATE_ORDER`: pedido já registrado para a `idempotency_key`.
- `DB_UNAVAILABLE`: banco de dados indisponível (transitório).

## Permissões necessárias
- `orders:write`
- `menu:read`

## Exemplos

### Exemplo 1 — Pedido de delivery
Input:
```json
{
  "channel": "delivery",
  "customer": { "name": "Ana Souza", "phone": "+5511988887777" },
  "items": [
    { "sku": "PIZ-CALABRESA-G", "name": "Pizza Calabresa G", "qty": 2, "unit_price": 49.9 },
    { "sku": "BEB-REFRI-2L", "name": "Refrigerante 2L", "qty": 1, "unit_price": 12.0 }
  ],
  "delivery_address": { "street": "Rua das Flores, 120", "district": "Centro" },
  "idempotency_key": "PED-4821"
}
```
Output:
```json
{
  "order_id": "ORD-77120",
  "order_number": 4821,
  "total_amount": 111.8,
  "currency": "BRL",
  "status": "recebido",
  "created_at": "2026-07-03T19:20:00Z"
}
```

### Exemplo 2 — Pedido de mesa
Input:
```json
{
  "channel": "mesa",
  "table_number": 12,
  "customer": { "name": "Mesa 12" },
  "items": [
    { "sku": "PRT-EXECUTIVO", "name": "Prato Executivo", "qty": 3, "unit_price": 34.5 }
  ],
  "notes": "Um sem cebola"
}
```
Output:
```json
{
  "order_id": "ORD-77121",
  "order_number": 4822,
  "total_amount": 103.5,
  "currency": "BRL",
  "status": "recebido",
  "created_at": "2026-07-03T19:22:15Z"
}
```
