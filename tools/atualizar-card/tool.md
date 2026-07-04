# Atualizar Card

## Nome
Atualizar Card (`atualizar-card`)

## Objetivo
Atualizar campos de um card existente no quadro Kanban, como título, descrição, prioridade, responsável, prazo ou etiquetas, sem alterar sua coluna.

## Quando usar
- Quando informações de um pedido mudam (ex.: cliente adiciona item, altera observação).
- Quando é preciso reatribuir o responsável ou ajustar a prioridade.
- Quando o prazo estimado é revisado.

## Agentes que usam
- `agente-atendimento`
- `agente-gerente`
- `agente-cozinha`

## MCP/Method subjacente
- MCP: `kanban-mcp`
- Método: `updateCard`

## Parâmetros de entrada
| Nome | Tipo | Obrigatório | Descrição |
|------|------|-------------|-----------|
| `card_id` | string | Sim | Identificador do card a ser atualizado. |
| `title` | string | Não | Novo título do card. |
| `description` | string | Não | Nova descrição/observações. |
| `priority` | string | Não | Nova prioridade: `baixa`, `media`, `alta`, `urgente`. |
| `assignee` | string | Não | Novo responsável. |
| `due_at` | string (ISO 8601) | Não | Novo prazo estimado. |
| `labels` | array<string> | Não | Conjunto de etiquetas (substitui as anteriores). |
| `expected_version` | integer | Não | Versão esperada do card, para controle de concorrência otimista. |

## Retorno
Objeto com o card atualizado:
- `card_id` (string): identificador do card.
- `updated_fields` (array<string>): campos efetivamente alterados.
- `version` (integer): nova versão do card.
- `updated_at` (string ISO 8601): data/hora da atualização.

## Erros possíveis
- `CARD_NOT_FOUND`: o `card_id` informado não existe.
- `VALIDATION_ERROR`: nenhum campo atualizável informado ou valor inválido.
- `VERSION_CONFLICT`: `expected_version` não corresponde à versão atual (concorrência).
- `KANBAN_UNAVAILABLE`: serviço Kanban indisponível (transitório).

## Permissões necessárias
- `kanban:card:write`

## Exemplos

### Exemplo 1 — Ajustar prioridade e responsável
Input:
```json
{
  "card_id": "CARD-9f3a2",
  "priority": "urgente",
  "assignee": "pizzaiolo-02"
}
```
Output:
```json
{
  "card_id": "CARD-9f3a2",
  "updated_fields": ["priority", "assignee"],
  "version": 3,
  "updated_at": "2026-07-03T18:50:22Z"
}
```

### Exemplo 2 — Atualizar observação do pedido com controle de versão
Input:
```json
{
  "card_id": "CARD-1b77c",
  "description": "Cliente pediu sem cebola. Entregar até 20h.",
  "labels": ["mesa-12", "sem-cebola"],
  "expected_version": 2
}
```
Output:
```json
{
  "card_id": "CARD-1b77c",
  "updated_fields": ["description", "labels"],
  "version": 3,
  "updated_at": "2026-07-03T18:52:05Z"
}
```
