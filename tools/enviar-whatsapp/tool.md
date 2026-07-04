# Enviar WhatsApp

## Nome
Enviar WhatsApp (`enviar-whatsapp`)

## Objetivo
Enviar uma mensagem ao cliente via WhatsApp, seja texto livre ou template aprovado, para confirmação de pedidos, atualizações de status e comunicação de atendimento.

## Quando usar
- Ao confirmar o recebimento de um pedido.
- Para notificar mudanças de status (em preparo, saiu para entrega, pronto).
- Para responder dúvidas do cliente durante o atendimento.

## Agentes que usam
- `agente-atendimento`
- `agente-gerente`

## MCP/Method subjacente
- MCP: `whatsapp-mcp`
- Método: `sendMessage`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `to` | string | Sim | Número do destinatário no formato E.164 (ex.: `+5511988887777`). |
| `type` | string | Não | Tipo de mensagem: `text` ou `template`. Padrão: `text`. |
| `text` | string | Condicional | Conteúdo da mensagem quando `type=text`. |
| `template_name` | string | Condicional | Nome do template aprovado quando `type=template`. |
| `template_params` | array<string> | Não | Parâmetros posicionais do template. |
| `order_ref` | string | Não | Referência do pedido associado (auditoria). |
| `idempotency_key` | string | Não | Evita reenvio duplicado da mesma mensagem. |

## Retorno
Objeto com o resultado do envio:
- `message_id` (string): identificador da mensagem no provedor.
- `to` (string): destinatário.
- `status` (string): estado do envio (`enfileirada`, `enviada`).
- `sent_at` (string ISO 8601): data/hora do envio.

## Erros possíveis
- `INVALID_PHONE`: número de destino inválido.
- `TEMPLATE_NOT_APPROVED`: template inexistente ou não aprovado.
- `WINDOW_EXPIRED`: janela de 24h de sessão expirada (exige template).
- `RATE_LIMITED`: limite de envio atingido (transitório).
- `WHATSAPP_UNAVAILABLE`: provedor indisponível (transitório).

## Permissões necessárias
- `whatsapp:message:send`

## Exemplos

### Exemplo 1 — Mensagem de texto confirmando pedido
Input:
```json
{
  "to": "+5511988887777",
  "type": "text",
  "text": "Olá, Ana! Seu pedido #4821 foi recebido e já está em preparo. 🍕",
  "order_ref": "PED-4821"
}
```
Output:
```json
{
  "message_id": "wamid.ABC123",
  "to": "+5511988887777",
  "status": "enfileirada",
  "sent_at": "2026-07-03T19:21:00Z"
}
```

### Exemplo 2 — Template de saiu para entrega
Input:
```json
{
  "to": "+5511988887777",
  "type": "template",
  "template_name": "pedido_saiu_entrega",
  "template_params": ["4821", "30 min"],
  "order_ref": "PED-4821"
}
```
Output:
```json
{
  "message_id": "wamid.DEF456",
  "to": "+5511988887777",
  "status": "enviada",
  "sent_at": "2026-07-03T19:45:10Z"
}
```
