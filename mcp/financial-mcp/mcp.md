# Financial MCP

## Nome
Financial MCP (`financial-mcp`)

## Objetivo
Servidor MCP para a contabilidade operacional do restaurante: lançamentos financeiros (entradas e saídas), geração de relatórios e fechamento de caixa por sessão/turno. Consolida valores em BRL.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `fin://entries` | Lançamentos | Lançamentos de débito e crédito |
| `fin://reports` | Relatórios | Relatórios financeiros consolidados |
| `fin://cashier_sessions` | Sessões de caixa | Aberturas e fechamentos de caixa |

## Methods
- `postEntry(input: EntryInput) -> Entry`: Registra um lançamento financeiro (receita ou despesa).
- `getReport(tipo: string, from: string, to: string) -> Report`: Gera um relatório consolidado por período.
- `closeCashier(sessionId: string) -> CashierSession`: Fecha uma sessão de caixa, conferindo saldo esperado x apurado.

## Schemas
- **Entry**: `id`, `tipo` (receita|despesa), `categoria`, `valor` (BRL), `orderId?`, `sessionId`, `criadoEm`.
- **Report**: `tipo` (diario|mensal|dre), `periodo`, `totalReceitas` (BRL), `totalDespesas` (BRL), `saldo` (BRL).
- **CashierSession**: `id`, `operador`, `abertura` (BRL), `apurado` (BRL), `esperado` (BRL), `diferenca` (BRL), `status` (aberta|fechada).

## Authentication
OAuth2 (client credentials) com escopos financeiros; auditoria obrigatória em todos os lançamentos.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-caixa | postEntry, closeCashier |
| agente-gerente | postEntry, getReport, closeCashier |
| agente-contabil | getReport |

## Events
- Emite: `finance.entry_posted`, `finance.cashier_closed`, `finance.report_generated`.
- Consome: `payment.completed` (lança receita), `payment.refunded` (lança estorno), `inventory.restocked` (lança despesa de insumo).

## Exemplos

### postEntry
Requisição:
```json
{ "method": "postEntry", "params": { "tipo": "receita", "categoria": "vendas", "valor": 179.80, "orderId": "o-9001", "sessionId": "cs-01" } }
```
Resposta:
```json
{ "result": { "id": "en-1200", "tipo": "receita", "valor": 179.80, "sessionId": "cs-01", "criadoEm": "2026-07-03T21:06:00-03:00" } }
```

### closeCashier
Requisição:
```json
{ "method": "closeCashier", "params": { "sessionId": "cs-01" } }
```
Resposta:
```json
{ "result": { "id": "cs-01", "operador": "Maria", "abertura": 200.00, "apurado": 1850.30, "esperado": 1850.30, "diferenca": 0.00, "status": "fechada" } }
```
