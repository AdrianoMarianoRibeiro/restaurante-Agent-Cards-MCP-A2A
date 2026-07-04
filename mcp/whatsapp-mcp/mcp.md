# WhatsApp MCP

## Nome
WhatsApp MCP (`whatsapp-mcp`)

## Objetivo
Servidor MCP que integra o restaurante à API do WhatsApp Business, permitindo enviar mensagens livres e mensagens baseadas em templates aprovados (confirmação de reserva, pedido pronto, promoções).

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `wa://conversations` | Conversas | Histórico de conversas por cliente |
| `wa://templates` | Templates | Modelos de mensagem aprovados pela Meta |

## Methods
- `sendMessage(to: string, text: string) -> MessageResult`: Envia uma mensagem de texto livre (dentro da janela de 24h).
- `sendTemplate(to: string, templateName: string, params: string[]) -> MessageResult`: Envia mensagem baseada em template aprovado.

## Schemas
- **Conversation**: `id`, `telefone`, `clienteId?`, `ultimaMensagemEm`, `janelaAberta` (boolean).
- **Template**: `nome`, `idioma`, `categoria` (utility|marketing), `placeholders`.
- **MessageResult**: `id`, `to`, `status` (enviado|entregue|lido|falhou), `enviadoEm`.

## Authentication
OAuth2 (Meta Business), escopos de envio de mensagens.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | sendMessage, sendTemplate |
| agente-marketing | sendTemplate |
| agente-gerente | sendMessage, sendTemplate |

## Events
- Emite: `whatsapp.message_sent`, `whatsapp.message_failed`, `whatsapp.message_received`.
- Consome: `order.ready` (avisa cliente), `reservation.confirmed` (envia template).

## Exemplos

### sendMessage
Requisição:
```json
{ "method": "sendMessage", "params": { "to": "+5511998877665", "text": "Seu pedido está pronto para retirada!" } }
```
Resposta:
```json
{ "result": { "id": "wam-001", "to": "+5511998877665", "status": "enviado", "enviadoEm": "2026-07-03T21:10:00-03:00" } }
```

### sendTemplate
Requisição:
```json
{ "method": "sendTemplate", "params": { "to": "+5511998877665", "templateName": "confirmacao_reserva", "params": ["João", "03/07 às 20h", "mesa 05"] } }
```
Resposta:
```json
{ "result": { "id": "wam-002", "to": "+5511998877665", "status": "entregue" } }
```
