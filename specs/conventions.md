# Convenções de Spec-Based Development

Este projeto trata **specs como fonte de verdade**. O código em `app/` é uma
**projeção executável** dessas specs — pode ser regenerado por agentes de IA.

## Camadas e artefatos

| Camada   | Pasta            | Par de arquivos                     |
|----------|------------------|-------------------------------------|
| Agentes  | `agents/<id>/`   | `agent.md` + `agent.spec.yaml`      |
| MCPs     | `mcp/<id>/`      | `mcp.md` + `mcp.spec.yaml`          |
| Tools    | `tools/<id>/`    | `tool.md` + `tool.spec.yaml`        |
| A2A      | `a2a/`           | `a2a-contracts.md` + `a2a.spec.yaml` + `message-schemas.yaml` |
| Kanban   | `kanban/`        | `kanban-model.md` + `kanban.spec.yaml` + `card.sample.json` |
| Sistema  | `specs/`         | `system.spec.yaml` + `conventions.md` |
| Observ.  | `observability/` | `observability.spec.yaml`           |
| Diagramas| `diagrams/`      | `diagrams.md`                       |

## Regras de consistência (invariantes)

1. **IDs estáveis**: o `id` de um agente/MCP/tool é o nome da pasta e a chave usada em specs cruzadas.
2. **Eventos A2A canônicos**: `task.assigned` (coordenador→especialista); `task.accepted`/`task.completed`/`task.failed` (especialista→coordenador). Eventos de card: `card.created`, `card.moved`, `card.validated`, `card.done`, `card.rejected`.
3. **Todo tool referencia um MCP+method** existentes (`backing_mcp`, `backing_method`).
4. **Least-privilege**: `allowed_tools` e `allowed_mcps` do agente devem cobrir exatamente o que o agente usa.
5. **Versionamento SemVer** em cada spec (`version`).
6. **trace_id por card** propaga em A2A e MCP (ver `observability/`).

## Ciclo de geração de código

```
spec (yaml/md)  ──►  agente gerador  ──►  código (app/backend, app/frontend, MCP servers)
        ▲                                            │
        └──────────────── verificação/testes ◄───────┘
```

## Estados do Kanban (canônico)

`backlog → analysis → todo → execution → waiting → done` · desvios: `cancelled`, retorno `waiting → todo`.
