# Delivery MCP

## Nome
Delivery MCP (`delivery-mcp`)

## Objetivo
Servidor MCP que coordena entregas do restaurante: cotação de frete, despacho de pedidos a entregadores e rastreamento em tempo real, com gestão de rotas.

## Resources
| URI | Nome | Descrição |
|-----|------|-----------|
| `del://deliveries` | Entregas | Entregas em andamento e concluídas |
| `del://drivers` | Entregadores | Cadastro e disponibilidade de entregadores |
| `del://routes` | Rotas | Rotas planejadas e otimizadas |

## Methods
- `quote(origem: Address, destino: Address) -> Quote`: Calcula o valor do frete em BRL e o tempo estimado.
- `dispatch(orderId: string, destino: Address) -> Delivery`: Despacha um pedido, alocando o entregador mais próximo.
- `trackDriver(deliveryId: string) -> DriverPosition`: Retorna a posição atual do entregador.

## Schemas
- **Address**: `logradouro`, `numero`, `bairro`, `cidade`, `cep`, `lat?`, `lng?`.
- **Quote**: `valorFrete` (BRL), `distanciaKm`, `tempoEstimadoMin`.
- **Delivery**: `id`, `orderId`, `driverId`, `status` (aguardando|coletado|em_rota|entregue), `criadoEm`.
- **Driver**: `id`, `nome`, `veiculo` (moto|bike|carro), `disponivel`.
- **DriverPosition**: `driverId`, `lat`, `lng`, `atualizadoEm`.

## Authentication
API Key por serviço (`X-API-Key`), escopos de despacho e rastreamento.

## Permissions
| Role / Agente | Methods permitidos |
|---------------|--------------------|
| agente-atendimento | quote, dispatch, trackDriver |
| agente-delivery | quote, dispatch, trackDriver |
| agente-gerente | todos |

## Events
- Emite: `delivery.dispatched`, `delivery.delivered`, `delivery.status_changed`.
- Consome: `order.ready` (dispara despacho), `payment.completed` (libera entrega).

## Exemplos

### quote
Requisição:
```json
{ "method": "quote", "params": { "origem": { "cep": "01310-100" }, "destino": { "cep": "04538-132" } } }
```
Resposta:
```json
{ "result": { "valorFrete": 12.50, "distanciaKm": 6.3, "tempoEstimadoMin": 28 } }
```

### dispatch
Requisição:
```json
{ "method": "dispatch", "params": { "orderId": "o-9001", "destino": { "logradouro": "Av. Brasil", "numero": "500", "bairro": "Jardins", "cidade": "São Paulo", "cep": "04538-132" } } }
```
Resposta:
```json
{ "result": { "id": "dl-210", "orderId": "o-9001", "driverId": "dr-07", "status": "aguardando", "criadoEm": "2026-07-03T21:12:00-03:00" } }
```
