# Notification MCP

## Nome
Notification MCP (`notification-mcp`)

## Objetivo
Servidor MCP responsável por entregar notificações a canais internos e assinantes (agentes, equipe, displays). Centraliza o envio pontual (`notify`) e o envio em massa (`broadcast`).

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `notif://channels` | Canais | Canais de entrega (salão, cozinha, gerência, push) |
| `notif://subscriptions` | Assinaturas | Vínculo entre assinantes e canais |

## Methods
- `notify(channel: string, message: Message) -> Delivery`: Envia uma notificação a um canal específico.
- `broadcast(channels: string[], message: Message) -> Delivery[]`: Envia a mesma mensagem para múltiplos canais.

## Schemas
- **Message**: `titulo`, `corpo`, `nivel` (info|aviso|urgente), `metadata?`.
- **Channel**: `id`, `nome`, `tipo` (interno|push|display), `ativo`.
- **Subscription**: `id`, `channelId`, `assinante`, `criadoEm`.
- **Delivery**: `id`, `channelId`, `status` (enviado|falhou), `enviadoEm`.

## Authentication
API Key por serviço (`X-API-Key`), escopo de publicação.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | notify |
| agente-cozinha | notify |
| agente-gerente | notify, broadcast |
| agente-orquestrador | notify, broadcast |

## Events
- Emite: `notification.delivered`, `notification.failed`.
- Consome: `order.created`, `payment.completed`, `inventory.low_stock` (dispara alertas).

## Exemplos

### notify
Requisição:
```json
{ "method": "notify", "params": { "channel": "cozinha", "message": { "titulo": "Novo pedido", "corpo": "Mesa 05 - 2 itens", "nivel": "info" } } }
```
Resposta:
```json
{ "result": { "id": "d-77", "channelId": "cozinha", "status": "enviado", "enviadoEm": "2026-07-03T20:16:00-03:00" } }
```

### broadcast
Requisição:
```json
{ "method": "broadcast", "params": { "channels": ["salao", "gerencia"], "message": { "titulo": "Estoque baixo", "corpo": "Picanha abaixo de 2 kg", "nivel": "aviso" } } }
```
Resposta:
```json
{ "result": [ { "id": "d-78", "channelId": "salao", "status": "enviado" }, { "id": "d-79", "channelId": "gerencia", "status": "enviado" } ] }
```
