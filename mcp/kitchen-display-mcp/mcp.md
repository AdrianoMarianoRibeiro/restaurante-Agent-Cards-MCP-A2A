# Kitchen Display MCP

## Nome
Kitchen Display MCP (`kitchen-display-mcp`)

## Objetivo
Servidor MCP que gerencia o KDS (Kitchen Display System), exibindo tickets de preparo por estação de cozinha. Permite empurrar novos tickets, atualizar itens e dar "bump" (concluir) quando o prato fica pronto.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `kds://tickets` | Tickets | Comandas de preparo exibidas na cozinha |
| `kds://stations` | Estações | Estações de trabalho (grelha, fritadeira, saladas) |

## Methods
- `pushTicket(input: TicketInput) -> Ticket`: Envia um novo ticket para uma estação.
- `updateTicket(ticketId: string, patch: TicketPatch) -> Ticket`: Atualiza itens ou status de um ticket.
- `bump(ticketId: string) -> Ticket`: Marca o ticket como pronto e o remove da fila ativa.

## Schemas
- **Ticket**: `id`, `orderId`, `stationId`, `itens[]` (nome, quantidade, observacao), `status` (fila|preparando|pronto), `tempoDecorrido`, `criadoEm`.
- **Station**: `id`, `nome`, `tipo` (grelha|fritadeira|saladas|sobremesas), `ativa`.

## Authentication
API Key por serviço (`X-API-Key`), escopos de escrita de tickets.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | pushTicket |
| agente-cozinha | pushTicket, updateTicket, bump |
| agente-gerente | todos |

## Events
- Emite: `kitchen.ticket_pushed`, `kitchen.ticket_bumped`, `kitchen.ticket_updated`.
- Consome: `order.created` (gera ticket), `order.cancelled` (remove ticket).

## Exemplos

### pushTicket
Requisição:
```json
{ "method": "pushTicket", "params": { "orderId": "o-9001", "stationId": "st-grelha", "itens": [ { "nome": "Picanha na chapa", "quantidade": 2, "observacao": "ao ponto" } ] } }
```
Resposta:
```json
{ "result": { "id": "tk-450", "orderId": "o-9001", "stationId": "st-grelha", "status": "fila", "criadoEm": "2026-07-03T20:16:30-03:00" } }
```

### bump
Requisição:
```json
{ "method": "bump", "params": { "ticketId": "tk-450" } }
```
Resposta:
```json
{ "result": { "id": "tk-450", "status": "pronto", "tempoDecorrido": 720 } }
```
