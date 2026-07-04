'use strict';
/**
 * registry.js — Fonte única de verdade em runtime, derivada das Specs.
 * Descreve agentes, MCPs, tools e o modelo Kanban.
 * As specs em /agents, /mcp, /tools são a especificação; este arquivo é a
 * projeção executável dessas specs para o motor de demonstração.
 */

// ----------------------------------------------------------------------------
// KANBAN — colunas / estados do card
// ----------------------------------------------------------------------------
const COLUMNS = [
  { id: 'backlog',   name: 'Backlog',      wip: null },
  { id: 'todo',      name: 'A Fazer',      wip: null },
  { id: 'analysis',  name: 'Em Análise',   wip: 3 },
  { id: 'execution', name: 'Em Execução',  wip: 5 },
  { id: 'waiting',   name: 'Aguardando',   wip: null },
  { id: 'done',      name: 'Concluído',    wip: null },
  { id: 'cancelled', name: 'Cancelado',    wip: null },
];

// ----------------------------------------------------------------------------
// MCPs — contratos disponíveis (mock executável)
// ----------------------------------------------------------------------------
const MCPS = {
  'restaurant-db-mcp': { name: 'Restaurant Database MCP', methods: ['getMenu', 'getTable', 'getOrder', 'saveOrder'] },
  'kanban-mcp':        { name: 'Kanban MCP',              methods: ['createCard', 'moveCard', 'updateCard', 'getCard'] },
  'notification-mcp':  { name: 'Notification MCP',        methods: ['notify', 'broadcast'] },
  'inventory-mcp':     { name: 'Inventory MCP',           methods: ['checkStock', 'reserve', 'consume', 'restock'] },
  'payment-mcp':       { name: 'Payment MCP',             methods: ['charge', 'refund', 'getBalance'] },
  'kitchen-display-mcp':{ name: 'Kitchen Display MCP',    methods: ['pushTicket', 'updateTicket', 'bump'] },
  'whatsapp-mcp':      { name: 'WhatsApp MCP',            methods: ['sendMessage', 'sendTemplate'] },
  'calendar-mcp':      { name: 'Calendar MCP',            methods: ['createEvent', 'listEvents'] },
  'delivery-mcp':      { name: 'Delivery MCP',            methods: ['dispatch', 'trackDriver', 'quote'] },
  'financial-mcp':     { name: 'Financial MCP',           methods: ['postEntry', 'getReport', 'closeCashier'] },
};

// ----------------------------------------------------------------------------
// AGENTES — coordenador + especialistas
// capabilities = pesos por palavra-chave usados pelo classificador do Coordenador
// ----------------------------------------------------------------------------
const AGENTS = {
  coordenador: {
    id: 'coordenador', name: 'Coordenador', emoji: '🧭', role: 'orchestrator',
    objetivo: 'Analisar cards, classificar por especialidade e delegar via A2A.',
    capabilities: [],
    mcps: ['kanban-mcp', 'notification-mcp'],
    consumes: ['card.created', 'task.completed', 'task.failed'],
    publishes: ['task.assigned', 'card.validated', 'card.done', 'card.rejected'],
    tools: ['criar-card', 'atualizar-card', 'mover-card', 'atualizar-status'],
  },
  cozinheiro: {
    id: 'cozinheiro', name: 'Cozinheiro', emoji: '👨‍🍳', role: 'specialist',
    objetivo: 'Preparar pratos do cardápio conforme os pedidos.',
    capabilities: ['prato','preparar','cozinhar','pedido','cozinha','receita','grelhar','fritar','assar','menu','prato principal','entrada','sobremesa'],
    mcps: ['kitchen-display-mcp', 'restaurant-db-mcp', 'inventory-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['imprimir-pedido','consultar-estoque','atualizar-status'],
  },
  'auxiliar-cozinha': {
    id: 'auxiliar-cozinha', name: 'Auxiliar de Cozinha', emoji: '🔪', role: 'specialist',
    objetivo: 'Preparar insumos (mise en place), higienizar e apoiar o cozinheiro.',
    capabilities: ['descascar','cortar','picar','mise en place','higienizar','preparo','insumo','lavar louça','apoio cozinha','pré-preparo'],
    mcps: ['kitchen-display-mcp', 'inventory-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['consultar-estoque','atualizar-status'],
  },
  garcom: {
    id: 'garcom', name: 'Garçom', emoji: '🍽️', role: 'specialist',
    objetivo: 'Atender mesas, anotar pedidos e servir os clientes.',
    capabilities: ['mesa','atender','anotar','servir','cliente','pedido mesa','comanda','garçom','atendimento','salão'],
    mcps: ['restaurant-db-mcp', 'kitchen-display-mcp', 'notification-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['emitir-pedido','imprimir-pedido','atualizar-status'],
  },
  caixa: {
    id: 'caixa', name: 'Caixa', emoji: '💳', role: 'specialist',
    objetivo: 'Fechar contas, registrar pagamentos e emitir comprovantes.',
    capabilities: ['pagamento','pagar','conta','fechar conta','caixa','cobrar','recibo','comprovante','troco','cartão','pix','dinheiro'],
    mcps: ['payment-mcp', 'financial-mcp', 'restaurant-db-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['registrar-pagamento','consultar-financeiro','atualizar-status'],
  },
  estoquista: {
    id: 'estoquista', name: 'Estoquista', emoji: '📦', role: 'specialist',
    objetivo: 'Controlar estoque, conferir entradas e baixar consumo.',
    capabilities: ['estoque','inventário','contar','conferir','entrada','baixa','reposição','armazenar','validade','produto','insumo estoque'],
    mcps: ['inventory-mcp', 'restaurant-db-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['consultar-estoque','atualizar-status'],
  },
  compras: {
    id: 'compras', name: 'Compras', emoji: '🛒', role: 'specialist',
    objetivo: 'Cotar e comprar insumos junto a fornecedores.',
    capabilities: ['comprar','compra','cotação','fornecedor','pedido de compra','reabastecer','orçamento','negociar','ordem de compra'],
    mcps: ['inventory-mcp', 'financial-mcp', 'whatsapp-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['emitir-pedido','consultar-estoque','consultar-financeiro'],
  },
  limpeza: {
    id: 'limpeza', name: 'Limpeza', emoji: '🧹', role: 'specialist',
    objetivo: 'Higienizar salão, cozinha e banheiros conforme protocolo.',
    capabilities: ['limpar','limpeza','higienizar salão','faxina','banheiro','piso','desinfetar','organizar','arrumar mesa','sanitização'],
    mcps: ['notification-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['atualizar-status'],
  },
  delivery: {
    id: 'delivery', name: 'Delivery', emoji: '🛵', role: 'specialist',
    objetivo: 'Despachar e acompanhar entregas ao cliente.',
    capabilities: ['entregar','entrega','delivery','despachar','motoboy','rota','endereço','ifood','levar pedido','sair para entrega'],
    mcps: ['delivery-mcp', 'whatsapp-mcp', 'restaurant-db-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['emitir-pedido','enviar-whatsapp','atualizar-status'],
  },
  financeiro: {
    id: 'financeiro', name: 'Financeiro', emoji: '📊', role: 'specialist',
    objetivo: 'Consolidar receitas/despesas, fluxo de caixa e relatórios.',
    capabilities: ['financeiro','relatório','fluxo de caixa','despesa','receita','contas a pagar','contas a receber','fechamento','dre','lucro','balanço'],
    mcps: ['financial-mcp', 'payment-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['consultar-financeiro','registrar-pagamento'],
  },
  rh: {
    id: 'rh', name: 'RH / Escala', emoji: '🗓️', role: 'specialist',
    objetivo: 'Montar escalas de turno e gerir folgas da equipe.',
    capabilities: ['escala','turno','folga','plantão','horário equipe','férias','ponto','rh','contratar','recursos humanos'],
    mcps: ['calendar-mcp', 'notification-mcp'],
    consumes: ['task.assigned'], publishes: ['task.accepted','task.completed','task.failed'],
    tools: ['atualizar-status'],
  },
};

// TOOLS — catálogo de ferramentas
const TOOLS = {
  'criar-card':          { name: 'Criar Card',           mcp: 'kanban-mcp',      method: 'createCard' },
  'atualizar-card':      { name: 'Atualizar Card',       mcp: 'kanban-mcp',      method: 'updateCard' },
  'mover-card':          { name: 'Mover Card',           mcp: 'kanban-mcp',      method: 'moveCard' },
  'consultar-estoque':   { name: 'Consultar Estoque',    mcp: 'inventory-mcp',   method: 'checkStock' },
  'emitir-pedido':       { name: 'Emitir Pedido',        mcp: 'restaurant-db-mcp', method: 'saveOrder' },
  'enviar-whatsapp':     { name: 'Enviar WhatsApp',      mcp: 'whatsapp-mcp',    method: 'sendMessage' },
  'imprimir-pedido':     { name: 'Imprimir Pedido',      mcp: 'kitchen-display-mcp', method: 'pushTicket' },
  'consultar-financeiro':{ name: 'Consultar Financeiro', mcp: 'financial-mcp',   method: 'getReport' },
  'registrar-pagamento': { name: 'Registrar Pagamento',  mcp: 'payment-mcp',     method: 'charge' },
  'atualizar-status':    { name: 'Atualizar Status',     mcp: 'kanban-mcp',      method: 'moveCard' },
};

module.exports = { COLUMNS, MCPS, AGENTS, TOOLS };
