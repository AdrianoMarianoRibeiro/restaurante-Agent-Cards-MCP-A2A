# Consultar Financeiro

## Nome
Consultar Financeiro (`consultar-financeiro`)

## Objetivo
Consultar relatórios financeiros do restaurante (faturamento, ticket médio, formas de pagamento) para um período, apoiando decisões de gestão.

## Quando usar
- Ao gerar um resumo de vendas do dia ou período.
- Para acompanhar faturamento por canal ou forma de pagamento.
- Para responder perguntas do gestor sobre desempenho financeiro.

## Agentes que usam
- `agente-financeiro`
- `agente-gerente`

## MCP/Method subjacente
- MCP: `financial-mcp`
- Método: `getReport`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `report_type` | string | Sim | Tipo de relatório: `faturamento`, `ticket_medio`, `formas_pagamento`, `fluxo_caixa`. |
| `date_from` | string (ISO 8601 date) | Sim | Data inicial do período (inclusiva). |
| `date_to` | string (ISO 8601 date) | Sim | Data final do período (inclusiva). |
| `channel` | string | Não | Filtra por canal: `balcao`, `delivery`, `mesa`, `whatsapp`. |
| `granularity` | string | Não | Agrupamento: `dia`, `semana`, `mes`. Padrão: `dia`. |

## Retorno
Objeto com o relatório:
- `report_type` (string): tipo solicitado.
- `period` (object): `date_from` e `date_to` aplicados.
- `currency` (string): moeda (ex.: `BRL`).
- `total` (number): valor consolidado do período.
- `series` (array<object>): pontos do relatório com `label` e `value`.
- `generated_at` (string ISO 8601): data/hora de geração.

## Erros possíveis
- `INVALID_PERIOD`: `date_from` posterior a `date_to` ou datas inválidas.
- `UNKNOWN_REPORT`: `report_type` não suportado.
- `NO_DATA`: sem dados para o período/filtro informado.
- `FINANCIAL_UNAVAILABLE`: serviço financeiro indisponível (transitório).

## Permissões necessárias
- `financial:report:read`

## Exemplos

### Exemplo 1 — Faturamento diário do mês
Input:
```json
{
  "report_type": "faturamento",
  "date_from": "2026-07-01",
  "date_to": "2026-07-03",
  "granularity": "dia"
}
```
Output:
```json
{
  "report_type": "faturamento",
  "period": { "date_from": "2026-07-01", "date_to": "2026-07-03" },
  "currency": "BRL",
  "total": 8420.50,
  "series": [
    { "label": "2026-07-01", "value": 2810.00 },
    { "label": "2026-07-02", "value": 2950.50 },
    { "label": "2026-07-03", "value": 2660.00 }
  ],
  "generated_at": "2026-07-03T20:00:00Z"
}
```

### Exemplo 2 — Formas de pagamento no delivery
Input:
```json
{
  "report_type": "formas_pagamento",
  "date_from": "2026-07-03",
  "date_to": "2026-07-03",
  "channel": "delivery"
}
```
Output:
```json
{
  "report_type": "formas_pagamento",
  "period": { "date_from": "2026-07-03", "date_to": "2026-07-03" },
  "currency": "BRL",
  "total": 1980.00,
  "series": [
    { "label": "pix", "value": 1200.00 },
    { "label": "cartao_credito", "value": 620.00 },
    { "label": "dinheiro", "value": 160.00 }
  ],
  "generated_at": "2026-07-03T20:05:00Z"
}
```
