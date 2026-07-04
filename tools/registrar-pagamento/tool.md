# Registrar Pagamento

## Nome
Registrar Pagamento (`registrar-pagamento`)

## Objetivo
Cobrar e registrar o pagamento de um pedido, integrando ao provedor de pagamentos (Pix, cartão, dinheiro) e atualizando o status financeiro da ordem.

## Quando usar
- Ao fechar a conta de um pedido e cobrar o cliente.
- Para registrar um pagamento recebido em dinheiro no caixa.
- Para gerar uma cobrança Pix ou processar cartão.

## Agentes que usam
- `agente-atendimento`
- `agente-financeiro`

## MCP/Method subjacente
- MCP: `payment-mcp`
- Método: `charge`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `order_id` | string | Sim | Pedido ao qual o pagamento se refere. |
| `amount` | number | Sim | Valor a ser cobrado. |
| `currency` | string | Não | Moeda. Padrão: `BRL`. |
| `method` | string | Sim | Forma de pagamento: `pix`, `cartao_credito`, `cartao_debito`, `dinheiro`. |
| `installments` | integer | Não | Número de parcelas (cartão de crédito). Padrão: `1`. |
| `payer` | object | Não | Dados do pagador (`name`, `document`). |
| `idempotency_key` | string | Sim | Chave única para evitar cobrança duplicada. |

## Retorno
Objeto com o resultado da cobrança:
- `payment_id` (string): identificador do pagamento.
- `order_id` (string): pedido associado.
- `status` (string): `aprovado`, `pendente`, `recusado`.
- `amount` (number): valor cobrado.
- `method` (string): forma de pagamento.
- `pix_qr_code` (string): código Pix copia-e-cola (quando aplicável).
- `paid_at` (string ISO 8601): data/hora da confirmação (quando aprovado).

## Erros possíveis
- `ORDER_NOT_FOUND`: pedido inexistente.
- `AMOUNT_MISMATCH`: valor diverge do total do pedido.
- `PAYMENT_DECLINED`: pagamento recusado pelo emissor.
- `DUPLICATE_CHARGE`: cobrança já registrada para a `idempotency_key`.
- `GATEWAY_UNAVAILABLE`: provedor de pagamento indisponível (transitório).

## Permissões necessárias
- `payments:charge`
- `orders:read`

## Exemplos

### Exemplo 1 — Cobrança via Pix
Input:
```json
{
  "order_id": "ORD-77120",
  "amount": 111.8,
  "method": "pix",
  "payer": { "name": "Ana Souza" },
  "idempotency_key": "PAY-ORD-77120-1"
}
```
Output:
```json
{
  "payment_id": "PAY-33012",
  "order_id": "ORD-77120",
  "status": "pendente",
  "amount": 111.8,
  "method": "pix",
  "pix_qr_code": "00020126...br.gov.bcb.pix...6304ABCD",
  "paid_at": null
}
```

### Exemplo 2 — Cartão de crédito parcelado
Input:
```json
{
  "order_id": "ORD-77121",
  "amount": 103.5,
  "method": "cartao_credito",
  "installments": 2,
  "idempotency_key": "PAY-ORD-77121-1"
}
```
Output:
```json
{
  "payment_id": "PAY-33013",
  "order_id": "ORD-77121",
  "status": "aprovado",
  "amount": 103.5,
  "method": "cartao_credito",
  "paid_at": "2026-07-03T19:30:12Z"
}
```
