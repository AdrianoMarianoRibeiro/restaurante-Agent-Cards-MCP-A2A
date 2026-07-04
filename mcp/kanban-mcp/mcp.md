# Kanban MCP

## Nome
Kanban MCP (`kanban-mcp`)

## Objetivo
Servidor MCP que gerencia o quadro Kanban operacional do restaurante, usado para acompanhar o fluxo de pedidos e tarefas (Recebido, Em preparo, Pronto, Entregue). Consumido pelos agentes de cozinha, atendimento e gerência.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `kanban://cards` | Cartões | Cartões representando pedidos ou tarefas |
| `kanban://columns` | Colunas | Colunas do fluxo (etapas do processo) |
| `kanban://board` | Quadro | Metadados do quadro e ordenação |

## Methods
- `createCard(input: CardInput) -> Card`: Cria um cartão na coluna inicial do quadro.
- `moveCard(cardId: string, toColumnId: string, position?: number) -> Card`: Move um cartão entre colunas.
- `updateCard(cardId: string, patch: CardPatch) -> Card`: Atualiza campos de um cartão (título, prioridade, responsável).
- `getCard(cardId: string) -> Card`: Retorna um cartão específico.

## Schemas
- **Card**: `id`, `titulo`, `columnId`, `orderId?`, `prioridade` (baixa|media|alta), `responsavel?`, `position`, `atualizadoEm`.
- **Column**: `id`, `nome`, `ordem`, `wipLimit?`.
- **Board**: `id`, `nome`, `columns[]`.

## Authentication
API Key por serviço (`X-API-Key`), escopos de leitura/escrita de cartões.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | createCard, getCard, updateCard |
| agente-cozinha | moveCard, updateCard, getCard |
| agente-gerente | todos |

## Events
- Emite: `card.created`, `card.moved`, `card.updated`.
- Consome: `order.created` (cria cartão automaticamente), `kitchen.ticket_bumped` (move cartão para Pronto).

## Exemplos

### createCard
Requisição:
```json
{ "method": "createCard", "params": { "titulo": "Pedido mesa 05", "orderId": "o-9001", "prioridade": "alta" } }
```
Resposta:
```json
{ "result": { "id": "c-500", "titulo": "Pedido mesa 05", "columnId": "col-recebido", "prioridade": "alta", "position": 0 } }
```

### moveCard
Requisição:
```json
{ "method": "moveCard", "params": { "cardId": "c-500", "toColumnId": "col-preparo" } }
```
Resposta:
```json
{ "result": { "id": "c-500", "columnId": "col-preparo", "position": 2, "atualizadoEm": "2026-07-03T20:20:00-03:00" } }
```
