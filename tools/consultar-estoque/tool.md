# Consultar Estoque

## Nome
Consultar Estoque (`consultar-estoque`)

## Objetivo
Consultar o saldo atual de um insumo no estoque do restaurante, permitindo validar disponibilidade antes de aceitar pedidos ou disparar reposições.

## Quando usar
- Antes de confirmar um pedido que depende de insumos limitados.
- Ao verificar se um item do cardápio pode ser produzido.
- Para monitorar níveis mínimos e disparar reposição.

## Agentes que usam
- `agente-estoque`
- `agente-cozinha`
- `agente-atendimento`

## MCP/Method subjacente
- MCP: `inventory-mcp`
- Método: `checkStock`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `sku` | string | Sim | Código do insumo/produto a consultar. |
| `location_id` | string | Não | Depósito ou unidade. Padrão: `principal`. |
| `unit` | string | Não | Unidade desejada no retorno (`kg`, `un`, `l`). |

## Retorno
Objeto com o saldo do insumo:
- `sku` (string): código consultado.
- `name` (string): nome do insumo.
- `available_qty` (number): quantidade disponível.
- `reserved_qty` (number): quantidade reservada em pedidos abertos.
- `unit` (string): unidade de medida.
- `min_level` (number): nível mínimo configurado.
- `below_minimum` (boolean): indica se está abaixo do mínimo.
- `checked_at` (string ISO 8601): data/hora da consulta.

## Erros possíveis
- `SKU_NOT_FOUND`: o insumo informado não existe no catálogo.
- `LOCATION_NOT_FOUND`: depósito/unidade inexistente.
- `INVENTORY_UNAVAILABLE`: serviço de estoque indisponível (transitório).

## Permissões necessárias
- `inventory:stock:read`

## Exemplos

### Exemplo 1 — Consultar saldo de mussarela
Input:
```json
{
  "sku": "INS-MUSSARELA",
  "location_id": "principal",
  "unit": "kg"
}
```
Output:
```json
{
  "sku": "INS-MUSSARELA",
  "name": "Mussarela",
  "available_qty": 3.5,
  "reserved_qty": 1.0,
  "unit": "kg",
  "min_level": 5.0,
  "below_minimum": true,
  "checked_at": "2026-07-03T19:15:00Z"
}
```

### Exemplo 2 — Consultar refrigerante 2L
Input:
```json
{
  "sku": "BEB-REFRI-2L"
}
```
Output:
```json
{
  "sku": "BEB-REFRI-2L",
  "name": "Refrigerante 2L",
  "available_qty": 48,
  "reserved_qty": 6,
  "unit": "un",
  "min_level": 12,
  "below_minimum": false,
  "checked_at": "2026-07-03T19:16:30Z"
}
```
