# Inventory MCP

## Nome
Inventory MCP (`inventory-mcp`)

## Objetivo
Servidor MCP que controla o estoque de insumos do restaurante: consulta de disponibilidade, reserva para pedidos, baixa por consumo e reposição. Trabalha com unidades reais (kg, un, L) e controle por lote.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `inv://items` | Insumos | Cadastro de insumos e unidade de medida |
| `inv://batches` | Lotes | Lotes com validade e quantidade |
| `inv://stock_levels` | Níveis de estoque | Saldo atual e ponto de reposição |

## Methods
- `checkStock(itemId: string) -> StockLevel`: Consulta o saldo disponível de um insumo.
- `reserve(itemId: string, quantidade: number) -> Reservation`: Reserva quantidade para um pedido, evitando venda de item indisponível.
- `consume(itemId: string, quantidade: number, batchId?: string) -> StockLevel`: Baixa o estoque por consumo real (FIFO por lote se não informado).
- `restock(itemId: string, quantidade: number, validade?: string) -> Batch`: Registra entrada de um novo lote.

## Schemas
- **Item**: `id`, `nome`, `unidade` (kg|un|L), `pontoReposicao`.
- **Batch**: `id`, `itemId`, `quantidade`, `validade`, `entradaEm`.
- **StockLevel**: `itemId`, `disponivel`, `reservado`, `unidade`.
- **Reservation**: `id`, `itemId`, `quantidade`, `status` (ativa|liberada|consumida).

## Authentication
API Key por serviço (`X-API-Key`), escopos de leitura e movimentação de estoque.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | checkStock, reserve |
| agente-cozinha | checkStock, consume |
| agente-estoque | checkStock, reserve, consume, restock |
| agente-gerente | todos |

## Events
- Emite: `inventory.reserved`, `inventory.consumed`, `inventory.low_stock`, `inventory.restocked`.
- Consome: `order.created` (reserva insumos), `order.cancelled` (libera reserva).

## Exemplos

### checkStock
Requisição:
```json
{ "method": "checkStock", "params": { "itemId": "i-picanha" } }
```
Resposta:
```json
{ "result": { "itemId": "i-picanha", "disponivel": 12.5, "reservado": 2.0, "unidade": "kg" } }
```

### consume
Requisição:
```json
{ "method": "consume", "params": { "itemId": "i-picanha", "quantidade": 0.8 } }
```
Resposta:
```json
{ "result": { "itemId": "i-picanha", "disponivel": 11.7, "reservado": 1.2, "unidade": "kg" } }
```
