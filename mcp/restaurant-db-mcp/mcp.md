# Restaurant Database MCP

## Nome
Restaurant Database MCP (`restaurant-db-mcp`)

## Objetivo
Servidor MCP que expõe o banco de dados central do restaurante, fornecendo acesso ao cardápio, mesas, pedidos e clientes. É a fonte de verdade transacional consumida pelos agentes de atendimento, cozinha e caixa.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `db://menu` | Cardápio | Itens disponíveis, preços em BRL e categorias |
| `db://tables` | Mesas | Mesas do salão, capacidade e status de ocupação |
| `db://orders` | Pedidos | Comandas abertas e fechadas com itens e totais |
| `db://customers` | Clientes | Cadastro de clientes e histórico de consumo |

## Methods
- `getMenu(category?: string) -> MenuItem[]`: Retorna itens do cardápio, opcionalmente filtrados por categoria.
- `getTable(tableId: string) -> Table`: Retorna o estado atual de uma mesa (status, ocupantes, comanda vinculada).
- `getOrder(orderId: string) -> Order`: Retorna uma comanda completa com itens, quantidades e valores.
- `saveOrder(order: OrderInput) -> Order`: Cria ou atualiza uma comanda; recalcula totais em BRL e persiste.

## Schemas
- **MenuItem**: `id`, `nome`, `categoria`, `preco` (BRL), `disponivel`, `descricao`.
- **Table**: `id`, `numero`, `capacidade`, `status` (livre|ocupada|reservada), `orderId?`.
- **Order**: `id`, `tableId`, `itens[]` (menuItemId, quantidade, precoUnitario), `total` (BRL), `status` (aberta|fechada|cancelada), `criadoEm`.
- **Customer**: `id`, `nome`, `telefone`, `visitas`, `ticketMedio` (BRL).

## Authentication
API Key por serviço (`X-API-Key`). Chaves distintas por agente com escopos associados.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | getMenu, getTable, getOrder, saveOrder |
| agente-cozinha | getOrder, getMenu |
| agente-caixa | getOrder, getTable |
| agente-gerente | todos |

## Events
- Emite: `order.created`, `order.updated`, `table.status_changed`.
- Consome: `payment.completed` (para fechar comanda).

## Exemplos

### getMenu
Requisição:
```json
{ "method": "getMenu", "params": { "category": "pratos" } }
```
Resposta:
```json
{ "result": [ { "id": "m-101", "nome": "Picanha na chapa", "categoria": "pratos", "preco": 89.90, "disponivel": true } ] }
```

### saveOrder
Requisição:
```json
{ "method": "saveOrder", "params": { "tableId": "t-05", "itens": [ { "menuItemId": "m-101", "quantidade": 2 } ] } }
```
Resposta:
```json
{ "result": { "id": "o-9001", "tableId": "t-05", "total": 179.80, "status": "aberta", "criadoEm": "2026-07-03T20:15:00-03:00" } }
```
