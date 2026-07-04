# Payment MCP

## Nome
Payment MCP (`payment-mcp`)

## Objetivo
Servidor MCP que processa cobranças, estornos e consulta de saldo do restaurante. Integra-se ao gateway de pagamento e mantém o registro de transações e recibos em BRL.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `pay://transactions` | Transações | Cobranças e estornos processados |
| `pay://receipts` | Recibos | Comprovantes emitidos por transação |

## Methods
- `charge(input: ChargeInput) -> Transaction`: Efetua uma cobrança (pix, crédito, débito, dinheiro).
- `refund(transactionId: string, valor?: number) -> Transaction`: Estorna total ou parcialmente uma transação.
- `getBalance() -> Balance`: Retorna o saldo consolidado do estabelecimento em BRL.

## Schemas
- **Transaction**: `id`, `orderId`, `valor` (BRL), `metodo` (pix|credito|debito|dinheiro), `status` (aprovada|recusada|estornada), `criadoEm`.
- **Receipt**: `id`, `transactionId`, `url`, `emitidoEm`.
- **Balance**: `disponivel` (BRL), `pendente` (BRL), `moeda`.

## Authentication
OAuth2 (client credentials) com escopos de cobrança/estorno. Tokens de curta duração.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-caixa | charge, refund, getBalance |
| agente-gerente | charge, refund, getBalance |
| agente-atendimento | getBalance |

## Events
- Emite: `payment.completed`, `payment.refunded`, `payment.failed`.
- Consome: `order.updated` (para conciliar valor a cobrar).

## Exemplos

### charge
Requisição:
```json
{ "method": "charge", "params": { "orderId": "o-9001", "valor": 179.80, "metodo": "pix" } }
```
Resposta:
```json
{ "result": { "id": "tx-321", "orderId": "o-9001", "valor": 179.80, "metodo": "pix", "status": "aprovada", "criadoEm": "2026-07-03T21:05:00-03:00" } }
```

### refund
Requisição:
```json
{ "method": "refund", "params": { "transactionId": "tx-321", "valor": 89.90 } }
```
Resposta:
```json
{ "result": { "id": "tx-321", "status": "estornada", "valor": 89.90 } }
```
