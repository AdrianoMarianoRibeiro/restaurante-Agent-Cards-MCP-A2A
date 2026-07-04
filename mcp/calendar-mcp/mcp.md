# Calendar MCP

## Nome
Calendar MCP (`calendar-mcp`)

## Objetivo
Servidor MCP para gestão de agenda do restaurante: reservas de mesas, eventos privados e escalas de turno da equipe. Permite criar eventos e listar a agenda por período.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `cal://events` | Eventos | Reservas e eventos privados |
| `cal://shifts` | Turnos | Escalas de trabalho da equipe |

## Methods
- `createEvent(input: EventInput) -> Event`: Cria um evento (reserva, evento privado ou turno).
- `listEvents(from: string, to: string, tipo?: string) -> Event[]`: Lista eventos em um intervalo de datas.

## Schemas
- **Event**: `id`, `titulo`, `tipo` (reserva|evento|turno), `inicio` (ISO-8601), `fim`, `tableId?`, `responsavel?`, `status` (agendado|confirmado|cancelado).
- **Shift**: `id`, `funcionario`, `inicio`, `fim`, `funcao` (garcom|cozinheiro|caixa).

## Authentication
OAuth2 (Google/Microsoft Calendar) ou API Key interna, escopos de leitura/escrita de agenda.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | createEvent, listEvents |
| agente-gerente | createEvent, listEvents |
| agente-rh | createEvent, listEvents |

## Events
- Emite: `reservation.confirmed`, `event.created`, `shift.scheduled`.
- Consome: `whatsapp.message_received` (solicitação de reserva por cliente).

## Exemplos

### createEvent
Requisição:
```json
{ "method": "createEvent", "params": { "titulo": "Reserva João - 4 pessoas", "tipo": "reserva", "inicio": "2026-07-03T20:00:00-03:00", "fim": "2026-07-03T22:00:00-03:00", "tableId": "t-05" } }
```
Resposta:
```json
{ "result": { "id": "ev-880", "tipo": "reserva", "status": "confirmado", "tableId": "t-05" } }
```

### listEvents
Requisição:
```json
{ "method": "listEvents", "params": { "from": "2026-07-03", "to": "2026-07-03", "tipo": "reserva" } }
```
Resposta:
```json
{ "result": [ { "id": "ev-880", "titulo": "Reserva João - 4 pessoas", "inicio": "2026-07-03T20:00:00-03:00", "status": "confirmado" } ] }
```
