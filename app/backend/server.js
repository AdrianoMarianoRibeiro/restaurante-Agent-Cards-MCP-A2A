'use strict';
/**
 * server.js — Motor executável do sistema multiagente do restaurante.
 * Zero dependências (apenas Node core). Implementa:
 *   - Kanban em memória + histórico de cards
 *   - Event Bus (pub/sub) com streaming SSE para o front
 *   - Barramento A2A (envelope, estados, retry, DLQ, ack)
 *   - MCPs mock com log de chamadas (observabilidade)
 *   - Coordenador (classificação por capability) + especialistas
 *   - Observabilidade: logs, traces (spans), métricas, auditoria
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { COLUMNS, MCPS, AGENTS, TOOLS } = require('./registry');
const llm = require('./llm');

const PORT = process.env.PORT || 7070;
let AI_MODE = llm.enabled(); // execução real via LLM quando há chave

// Motor de orquestração: 'builtin' (nativo, event-driven) | 'langgraph' (StateGraph)
let ENGINE = 'builtin';
let GRAPH_AVAILABLE = false;
let graphEngine = null;

function thinking(agent, card_id, on) {
  broadcast({ kind: 'thinking', agent, card_id, on, ts: new Date(CLOCK).toISOString() });
}

// ============================================================================
// STORE — estado em memória
// ============================================================================
const store = {
  cards: new Map(),
  seq: 0,
  a2a: [],            // envelopes A2A
  dlq: [],            // dead letter queue
  mcpCalls: [],       // histórico de chamadas MCP
  logs: [],           // logs estruturados
  spans: [],          // tracing (spans planos com trace_id)
  metrics: { cards_created: 0, cards_done: 0, cards_cancelled: 0, a2a_sent: 0, a2a_acked: 0, a2a_retried: 0, mcp_calls: 0, by_agent: {} },
};

// clock determinístico (monotônico) para a demo
let CLOCK = Date.UTC(2026, 6, 3, 12, 0, 0);
const now = () => new Date(CLOCK).toISOString();
const tick = (ms = 0) => { CLOCK += ms; return now(); };
const uid = (p) => `${p}_${(++store.seq).toString(36)}${(CLOCK % 100000).toString(36)}`;

// ============================================================================
// EVENT BUS + SSE
// ============================================================================
const subscribers = new Set();
const handlers = new Map(); // event -> [fn]

function broadcast(event) {
  const line = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of subscribers) { try { res.write(line); } catch (_) {} }
}
function on(type, fn) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); }
function emit(type, payload, meta = {}) {
  const ev = { id: uid('ev'), type, ts: now(), payload, ...meta };
  log('info', `event:${type}`, meta.actor || 'system', payload);
  broadcast({ kind: 'event', ...ev });
  for (const fn of handlers.get(type) || []) { setTimeout(() => fn(ev), 0); }
  return ev;
}

// ============================================================================
// OBSERVABILIDADE
// ============================================================================
function log(level, msg, actor, data) {
  const entry = { ts: now(), level, actor, msg, data };
  store.logs.push(entry);
  if (store.logs.length > 500) store.logs.shift();
  broadcast({ kind: 'log', ...entry });
}
function span(trace_id, name, actor, attrs = {}) {
  const s = { id: uid('sp'), trace_id, name, actor, start: now(), attrs };
  store.spans.push(s);
  broadcast({ kind: 'span', ...s });
  return s;
}
function metric(key, sub) {
  if (sub) { store.metrics.by_agent[sub] = (store.metrics.by_agent[sub] || 0) + 1; }
  else if (key in store.metrics) store.metrics[key]++;
}

// ============================================================================
// MCP MOCK — executor de chamadas com log
// ============================================================================
function mcpCall(mcpId, method, actor, args = {}) {
  const mcp = MCPS[mcpId];
  const call = {
    id: uid('mcp'), mcp: mcpId, mcp_name: mcp ? mcp.name : mcpId,
    method, actor, args, ts: now(), status: 'ok', latency_ms: 40 + (store.seq % 5) * 15,
  };
  // resultado sintético por método
  const results = {
    checkStock: { item: args.item || 'insumo', qty: 12, unit: 'un', ok: true },
    reserve: { reserved: true, ref: uid('rsv') },
    consume: { consumed: true },
    charge: { paid: true, amount: args.amount || 89.9, method: args.method || 'pix', receipt: uid('rcp') },
    pushTicket: { ticket: uid('tk'), station: 'grill' },
    sendMessage: { delivered: true, to: args.to || '+55 11 90000-0000' },
    dispatch: { driver: 'Moto-07', eta_min: 28 },
    getReport: { revenue: 4820.5, expenses: 2110.0, net: 2710.5 },
    moveCard: { moved: true },
    createCard: { created: true },
    saveOrder: { order: uid('ord') },
    getMenu: { items: ['Bife à parmegiana', 'Risoto', 'Petit gâteau'] },
  };
  call.result = results[method] || { ok: true };
  store.mcpCalls.push(call);
  if (store.mcpCalls.length > 300) store.mcpCalls.shift();
  metric('mcp_calls');
  broadcast({ kind: 'mcp', ...call });
  log('debug', `mcp ${mcpId}.${method}()`, actor, call.result);
  return call.result;
}

// ============================================================================
// A2A BUS — comunicação agente-a-agente com envelope, retry, ack, DLQ
// ============================================================================
function a2aSend({ from, to, type, card_id, trace_id, payload, maxRetries = 2, route = true }) {
  const env = {
    id: uid('a2a'), protocol: 'a2a/1.0', from, to, type,
    card_id, trace_id, payload, state: 'SENT', route,
    attempt: 1, max_retries: maxRetries, ts: now(), acked: false, history: [],
  };
  env.history.push({ state: 'SENT', ts: now() });
  store.a2a.push(env);
  metric('a2a_sent');
  broadcast({ kind: 'a2a', ...env });
  log('info', `A2A ${from} → ${to} [${type}]`, from, { card_id, msg: env.id });

  // simula transporte + possível falha transitória no primeiro envio de tarefas
  deliver(env);
  return env;
}

function updateA2A(env, state, note) {
  env.state = state;
  env.history.push({ state, ts: now(), note });
  broadcast({ kind: 'a2a', ...env });
}

function deliver(env, delay = 350) {
  setTimeout(() => {
    const target = AGENTS[env.to];
    if (!target) { toDLQ(env, 'destinatário desconhecido'); return; }

    // falha transitória sintética: 1 em cada 7 primeiras entregas de task.assigned
    const flaky = env.type === 'task.assigned' && (store.seq % 7 === 0) && env.attempt === 1;
    if (flaky) {
      updateA2A(env, 'RETRYING', 'timeout transitório no destino');
      log('warn', `A2A retry ${env.to} [${env.type}]`, env.from, { attempt: env.attempt });
      metric('a2a_retried');
      if (env.attempt >= env.max_retries + 1) { toDLQ(env, 'excedeu retries'); return; }
      env.attempt++; env.history.push({ state: 'RETRY', ts: now(), attempt: env.attempt });
      deliver(env, 500);
      return;
    }

    // entrega + ACK
    updateA2A(env, 'DELIVERED');
    env.acked = true; metric('a2a_acked');
    updateA2A(env, 'ACKED');
    log('info', `A2A ACK ${env.to} [${env.type}]`, env.to, { msg: env.id });

    // roteia para handler do agente destino (pulado no modo LangGraph: route=false)
    const fn = handlers.get(`a2a:${env.to}:${env.type}`);
    if (env.route !== false && fn) fn.forEach((h) => h(env));
  }, delay);
}

function toDLQ(env, reason) {
  updateA2A(env, 'DEAD_LETTER', reason);
  store.dlq.push({ ...env, reason });
  broadcast({ kind: 'dlq', env: env.id, reason, ts: now() });
  log('error', `A2A DEAD LETTER ${env.to} [${env.type}]: ${reason}`, env.from, { msg: env.id });
  // compensação: notifica coordenador para reatribuir/cancelar
  const card = store.cards.get(env.card_id);
  if (card) failCard(card, `A2A dead-letter → ${env.to}: ${reason}`);
}

function onA2A(agent, type, fn) {
  const key = `a2a:${agent}:${type}`;
  if (!handlers.has(key)) handlers.set(key, []);
  handlers.get(key).push(fn);
}

// ============================================================================
// KANBAN
// ============================================================================
function moveCard(card, toStatus, actor, reason) {
  const from = card.status;
  const at = now();
  const last = card.history[card.history.length - 1];
  const duration_ms = last ? (Date.parse(at) - Date.parse(last.at)) : 0;
  card.status = toStatus;
  card.updatedAt = at;
  const entry = { from, to: toStatus, actor, at, duration_ms, reason };
  card.history.push({ ...entry, at });
  mcpCall('kanban-mcp', 'moveCard', actor, { card_id: card.id, from, to: toStatus });
  emit('card.moved', { card_id: card.id, from, to: toStatus, actor, reason, duration_ms }, { actor });
  broadcast({ kind: 'card', card: publicCard(card) });
  return card;
}

function publicCard(c) {
  return {
    id: c.id, title: c.title, description: c.description, status: c.status,
    priority: c.priority, assignee: c.assignee, assignee_name: c.assignee ? AGENTS[c.assignee]?.name : null,
    assignee_emoji: c.assignee ? AGENTS[c.assignee]?.emoji : null,
    createdAt: c.createdAt, updatedAt: c.updatedAt, history: c.history,
    classification: c.classification, result: c.result, trace_id: c.trace_id,
  };
}

// ============================================================================
// COORDENADOR — classificação por capability
// ============================================================================
function classifyKeyword(card) {
  const text = `${card.title} ${card.description}`.toLowerCase();
  const scores = [];
  for (const id of Object.keys(AGENTS)) {
    const a = AGENTS[id];
    if (a.role !== 'specialist') continue;
    let score = 0; const hits = [];
    for (const kw of a.capabilities) {
      if (text.includes(kw)) { score += kw.includes(' ') ? 2 : 1; hits.push(kw); }
    }
    if (score > 0) scores.push({ agent: id, name: a.name, score, hits });
  }
  scores.sort((x, y) => y.score - x.score);
  const best = scores[0] || { agent: 'auxiliar-cozinha', name: 'Auxiliar de Cozinha', score: 0, hits: [], fallback: true };
  best.reason = best.hits && best.hits.length ? `palavras-chave: ${best.hits.join(', ')}` : 'fallback (nenhuma capability casou)';
  return { best, ranking: scores.slice(0, 4), engine: 'keyword' };
}

async function classifyAI(card) {
  const specialists = Object.values(AGENTS).filter((a) => a.role === 'specialist')
    .map((a) => `- ${a.id}: ${a.objetivo}`).join('\n');
  const sys = `Você é o Coordenador de uma equipe de restaurante. Analise a tarefa e escolha UM especialista para executá-la.\nEspecialistas disponíveis (id: função):\n${specialists}\nResponda SOMENTE em JSON: {"agent":"<id exato>","reason":"<motivo em 1 frase>","confidence":<0 a 1>}`;
  const user = `Tarefa: ${card.title}\nDescrição: ${card.description || '(sem descrição)'}\nPrioridade: ${card.priority}`;
  const { content, usage } = await llm.chat(
    [{ role: 'system', content: sys }, { role: 'user', content: user }],
    { json: true, max_tokens: 200, temperature: 0.2 });
  const j = llm.parseJSON(content);
  if (j && AGENTS[j.agent] && AGENTS[j.agent].role === 'specialist') {
    return { agent: j.agent, reason: j.reason || '', confidence: j.confidence, usage };
  }
  return null;
}

async function classify(card) {
  if (AI_MODE) {
    try {
      const ai = await classifyAI(card);
      if (ai) {
        const a = AGENTS[ai.agent];
        log('info', `LLM classificou → ${a.name} (${ai.reason})`, 'coordenador', { tokens: ai.usage });
        return { best: { agent: ai.agent, name: a.name, score: 'IA', hits: [], reason: ai.reason, confidence: ai.confidence, ai: true }, ranking: [], engine: 'llm' };
      }
      log('warn', 'LLM não retornou agente válido — usando keyword', 'coordenador');
    } catch (e) { log('warn', `classificação LLM falhou: ${e.message} — fallback keyword`, 'coordenador'); }
  }
  return classifyKeyword(card);
}

async function handleCardCreated(ev) {
  const card = store.cards.get(ev.payload.card_id);
  if (!card) return;

  // Motor LangGraph dirige o fluxo (coordenador → especialista → validação)
  if (ENGINE === 'langgraph' && graphEngine) {
    try { await graphEngine.run(card); return; }
    catch (e) { log('error', `LangGraph run falhou: ${e.message} — usando motor nativo`, 'system'); }
  }

  const trace_id = card.trace_id;
  span(trace_id, 'coordenador.analyze', 'coordenador', { card: card.id });
  moveCard(card, 'analysis', 'coordenador', 'Coordenador iniciou análise');
  thinking('coordenador', card.id, true);

  const { best, ranking, engine } = await classify(card);
  thinking('coordenador', card.id, false);
  card.classification = { chosen: best.agent, chosen_name: best.name, score: best.score, matched: best.hits, reason: best.reason || '', ai: !!best.ai, engine, ranking };
  log('info', `Coordenador classificou card ${card.id} → ${best.name} [${engine}]`, 'coordenador', card.classification);
  emit('task.assigned', { card_id: card.id, agent: best.agent }, { actor: 'coordenador' });
  card.assignee = best.agent;
  moveCard(card, 'todo', 'coordenador', `Delegado a ${best.name} (${engine})`);

  a2aSend({
    from: 'coordenador', to: best.agent, type: 'task.assigned',
    card_id: card.id, trace_id,
    payload: { title: card.title, description: card.description, priority: card.priority, reason: best.reason },
  });
}

// ============================================================================
// ESPECIALISTAS — recebem task.assigned, executam via MCP, devolvem resultado
// ============================================================================
function registerSpecialists() {
  for (const id of Object.keys(AGENTS)) {
    const agent = AGENTS[id];
    if (agent.role !== 'specialist') continue;

    onA2A(id, 'task.assigned', async (env) => {
      const card = store.cards.get(env.card_id);
      if (!card) return;
      span(card.trace_id, `${id}.execute`, id, { card: card.id });

      // aceite
      a2aSend({ from: id, to: 'coordenador', type: 'task.accepted', card_id: card.id, trace_id: card.trace_id, payload: {} });
      moveCard(card, 'execution', id, `${agent.name} aceitou e iniciou execução`);
      metric(null, id);

      // executa de fato (LLM se AI_MODE, senão determinístico) + chamadas MCP
      thinking(id, card.id, true);
      const result = await executeTask(agent, card);
      thinking(id, card.id, false);
      card.result = result;
      broadcast({ kind: 'card', card: publicCard(card) });
      finishSpecialist(agent, card);
    });
  }
}

async function executeTask(agent, card) {
  // chamadas MCP reais (logadas na observabilidade)
  const used = [];
  for (const mcpId of agent.mcps) {
    const method = MCPS[mcpId].methods[0];
    const r = mcpCall(mcpId, method, agent.id, { card_id: card.id, item: card.title });
    used.push({ mcp: mcpId, method, result: r });
  }

  let summary = `${agent.name} executou "${card.title}".`;
  let steps = [];
  let note = '';
  let ai = false;

  if (AI_MODE) {
    try {
      const sys = `Você é o ${agent.name} de um restaurante. Seu objetivo: ${agent.objetivo} ` +
        `Você tem acesso aos MCPs: ${agent.mcps.join(', ')} e às ferramentas: ${agent.tools.join(', ')}. ` +
        `Execute a tarefa de forma realista, objetiva e no contexto de um restaurante brasileiro. ` +
        `Responda SOMENTE em JSON: {"steps":["passo 1","passo 2","..."],"result":"resultado final em 1-2 frases","note_to_coordinator":"observação curta ao coordenador"}`;
      const usr = `Tarefa: ${card.title}\nDescrição: ${card.description || '(sem descrição)'}\nPrioridade: ${card.priority}`;
      const { content, usage } = await llm.chat(
        [{ role: 'system', content: sys }, { role: 'user', content: usr }],
        { json: true, max_tokens: 500, temperature: 0.5 });
      const j = llm.parseJSON(content);
      if (j) {
        summary = j.result || summary;
        steps = Array.isArray(j.steps) ? j.steps : [];
        note = j.note_to_coordinator || '';
        ai = true;
        log('info', `${agent.name} executou via LLM: ${summary}`, agent.id, { tokens: usage });
      } else {
        log('warn', `LLM sem JSON válido (${agent.id}) — resultado determinístico`, agent.id);
      }
    } catch (e) {
      log('warn', `execução LLM falhou (${agent.id}): ${e.message} — fallback`, agent.id);
    }
  }
  return { summary, steps, note, mcps: used, ai, at: now() };
}

function finishSpecialist(agent, card) {
  moveCard(card, 'waiting', agent.id, `${agent.name} concluiu — aguardando validação do Coordenador`);
  a2aSend({
    from: agent.id, to: 'coordenador', type: 'task.completed',
    card_id: card.id, trace_id: card.trace_id, payload: { result: card.result },
  });
}

function handleTaskCompleted(env) {
  const card = store.cards.get(env.card_id);
  if (!card) return;
  span(card.trace_id, 'coordenador.validate', 'coordenador', { card: card.id });
  // validação do coordenador
  thinking('coordenador', card.id, true);
  setTimeout(() => {
    thinking('coordenador', card.id, false);
    emit('card.validated', { card_id: card.id }, { actor: 'coordenador' });
    moveCard(card, 'done', 'coordenador', 'Coordenador validou e finalizou o card');
    emit('card.done', { card_id: card.id }, { actor: 'coordenador' });
    metric('cards_done');
  }, 600);
}

function failCard(card, reason) {
  if (card.status === 'done' || card.status === 'cancelled') return;
  moveCard(card, 'cancelled', 'coordenador', reason);
  emit('card.rejected', { card_id: card.id, reason }, { actor: 'coordenador' });
  metric('cards_cancelled');
}

// ============================================================================
// WIRING de eventos
// ============================================================================
on('card.created', handleCardCreated);
onA2A('coordenador', 'task.completed', handleTaskCompleted);
registerSpecialists();

// ============================================================================
// MOTOR LANGGRAPH — hooks (efeitos colaterais) + inicialização
// ============================================================================
function makeGraphHooks() {
  return {
    onAnalyzeStart: async (cardId) => {
      const card = store.cards.get(cardId); if (!card) return;
      span(card.trace_id, 'coordenador.analyze', 'coordenador', { card: cardId });
      moveCard(card, 'analysis', 'coordenador', 'Coordenador (LangGraph) iniciou análise');
      thinking('coordenador', cardId, true);
    },
    onClassified: async (cardId, agentId, reason) => {
      const card = store.cards.get(cardId); if (!card) return;
      const a = AGENTS[agentId];
      thinking('coordenador', cardId, false);
      card.classification = { chosen: agentId, chosen_name: a.name, score: 'IA', matched: [], reason, ai: true, engine: 'langgraph', ranking: [] };
      emit('task.assigned', { card_id: cardId, agent: agentId }, { actor: 'coordenador' });
      card.assignee = agentId;
      moveCard(card, 'todo', 'coordenador', `Delegado a ${a.name} (LangGraph)`);
      a2aSend({ from: 'coordenador', to: agentId, type: 'task.assigned', card_id: cardId, trace_id: card.trace_id, payload: { reason }, route: false });
      broadcast({ kind: 'card', card: publicCard(card) });
    },
    onExecuteStart: async (cardId, agentId) => {
      const card = store.cards.get(cardId); if (!card) return;
      span(card.trace_id, `${agentId}.execute`, agentId, { card: cardId });
      a2aSend({ from: agentId, to: 'coordenador', type: 'task.accepted', card_id: cardId, trace_id: card.trace_id, payload: {}, route: false });
      moveCard(card, 'execution', agentId, `${AGENTS[agentId].name} aceitou (LangGraph)`);
      metric(null, agentId);
      thinking(agentId, cardId, true);
    },
    onExecuted: async (cardId, agentId, r) => {
      const card = store.cards.get(cardId); if (!card) return;
      const agent = AGENTS[agentId];
      const used = [];
      for (const mcpId of agent.mcps) {
        const method = MCPS[mcpId].methods[0];
        used.push({ mcp: mcpId, method, result: mcpCall(mcpId, method, agentId, { card_id: cardId, item: card.title }) });
      }
      card.result = { summary: r.summary, steps: r.steps, note: r.note, mcps: used, ai: true, engine: 'langgraph', at: now() };
      thinking(agentId, cardId, false);
      broadcast({ kind: 'card', card: publicCard(card) });
      moveCard(card, 'waiting', agentId, `${agent.name} concluiu (LangGraph) — aguardando validação`);
      a2aSend({ from: agentId, to: 'coordenador', type: 'task.completed', card_id: cardId, trace_id: card.trace_id, payload: { result: card.result }, route: false });
    },
    onValidate: async (cardId) => {
      const card = store.cards.get(cardId); if (!card) return;
      span(card.trace_id, 'coordenador.validate', 'coordenador', { card: cardId });
      thinking('coordenador', cardId, true);
      await new Promise((res) => setTimeout(res, 500));
      thinking('coordenador', cardId, false);
      emit('card.validated', { card_id: cardId }, { actor: 'coordenador' });
      moveCard(card, 'done', 'coordenador', 'Coordenador validou e finalizou (LangGraph)');
      emit('card.done', { card_id: cardId }, { actor: 'coordenador' });
      metric('cards_done');
    },
    classifyKeyword: (cardId) => {
      const card = store.cards.get(cardId);
      const { best } = classifyKeyword(card);
      return { agent: best.agent, reason: best.reason };
    },
    log: (level, msg, actor) => log(level, msg, actor || 'langgraph'),
  };
}

function initGraph() {
  if (!llm.enabled()) { log('info', 'LangGraph desativado (sem chave LLM) — motor nativo', 'system'); return; }
  try {
    const { buildGraph } = require('./graph');
    graphEngine = buildGraph({ agents: AGENTS, llmCfg: llm.CFG, hooks: makeGraphHooks() });
    GRAPH_AVAILABLE = true;
    ENGINE = 'langgraph'; // padrão quando disponível
    log('info', `Motor LangGraph inicializado (${llm.CFG.model}) — padrão`, 'system');
  } catch (e) {
    GRAPH_AVAILABLE = false;
    log('warn', `LangGraph indisponível: ${e.message} — motor nativo`, 'system');
  }
}
initGraph();

// ============================================================================
// API
// ============================================================================
function createCard({ title, description = '', priority = 'normal' }) {
  const id = uid('card');
  const trace_id = uid('trace');
  const card = {
    id, title, description, priority, status: 'backlog', assignee: null,
    trace_id, createdAt: now(), updatedAt: now(), history: [], result: null, classification: null,
  };
  card.history.push({ from: null, to: 'backlog', actor: 'cliente', at: now(), duration_ms: 0, reason: 'Card criado pelo cliente' });
  store.cards.set(id, card);
  metric('cards_created');
  mcpCall('kanban-mcp', 'createCard', 'cliente', { card_id: id, title });
  span(trace_id, 'card.created', 'cliente', { card: id });
  emit('card.created', { card_id: id, title }, { actor: 'cliente' });
  broadcast({ kind: 'card', card: publicCard(card) });
  return publicCard(card);
}

// ============================================================================
// HTTP SERVER
// ============================================================================
const FRONT = path.join(__dirname, '..', 'frontend');

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  // SSE stream
  if (p === '/api/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write(`retry: 3000\n\n`);
    subscribers.add(res);
    // snapshot inicial
    res.write(`data: ${JSON.stringify({ kind: 'snapshot', cards: [...store.cards.values()].map(publicCard), metrics: store.metrics })}\n\n`);
    req.on('close', () => subscribers.delete(res));
    return;
  }

  if (p === '/api/registry') return send(res, 200, { columns: COLUMNS, agents: AGENTS, mcps: MCPS, tools: TOOLS, ai: { available: llm.enabled(), enabled: AI_MODE, model: llm.CFG.model, base: llm.CFG.base }, engine: { current: ENGINE, langgraph_available: GRAPH_AVAILABLE } });
  if (p === '/api/engine' && req.method === 'POST') {
    const body = await readBody(req);
    if (body.engine === 'langgraph' && !GRAPH_AVAILABLE) return send(res, 400, { error: 'LangGraph indisponível (instale deps + configure chave)' });
    if (['builtin', 'langgraph'].includes(body.engine)) ENGINE = body.engine;
    log('info', `Motor de orquestração → ${ENGINE}`, 'system');
    broadcast({ kind: 'engine', engine: ENGINE });
    return send(res, 200, { engine: ENGINE });
  }
  if (p === '/api/graph') {
    if (!graphEngine) return send(res, 200, { mermaid: null, note: 'LangGraph não inicializado' });
    const mermaid = await graphEngine.mermaid();
    return send(res, 200, { mermaid });
  }
  if (p === '/api/mode' && req.method === 'POST') {
    const body = await readBody(req);
    if (!llm.enabled() && body.ai) return send(res, 400, { error: 'nenhuma chave LLM configurada' });
    AI_MODE = !!body.ai;
    log('info', `Modo de execução alterado → ${AI_MODE ? 'IA (' + llm.CFG.model + ')' : 'determinístico'}`, 'system');
    broadcast({ kind: 'mode', ai: AI_MODE, model: llm.CFG.model });
    return send(res, 200, { ai: AI_MODE, model: llm.CFG.model });
  }
  if (p === '/api/cards' && req.method === 'GET') return send(res, 200, [...store.cards.values()].map(publicCard));
  if (p === '/api/cards' && req.method === 'POST') {
    const body = await readBody(req);
    if (!body.title) return send(res, 400, { error: 'title obrigatório' });
    return send(res, 201, createCard(body));
  }
  if (p.startsWith('/api/cards/') && req.method === 'GET') {
    const c = store.cards.get(p.split('/')[3]);
    return c ? send(res, 200, publicCard(c)) : send(res, 404, { error: 'not found' });
  }
  if (p === '/api/observability') {
    return send(res, 200, {
      metrics: store.metrics, logs: store.logs.slice(-120), spans: store.spans.slice(-80),
      a2a: store.a2a.slice(-80), dlq: store.dlq, mcpCalls: store.mcpCalls.slice(-80),
    });
  }
  if (p === '/api/reset' && req.method === 'POST') {
    store.cards.clear();
    store.a2a.length = 0; store.dlq.length = 0; store.mcpCalls.length = 0;
    store.logs.length = 0; store.spans.length = 0;
    store.metrics = { cards_created: 0, cards_done: 0, cards_cancelled: 0, a2a_sent: 0, a2a_acked: 0, a2a_retried: 0, mcp_calls: 0, by_agent: {} };
    log('info', 'Estado reiniciado (reset)', 'system');
    broadcast({ kind: 'reset', ts: now() });
    return send(res, 200, { reset: true });
  }
  if (p === '/api/seed' && req.method === 'POST') {
    const samples = [
      { title: 'Preparar bife à parmegiana da mesa 4', description: 'Cliente pediu prato principal, cozinhar ao ponto', priority: 'alta' },
      { title: 'Fechar conta e registrar pagamento no pix da mesa 2', description: 'Cobrar total e emitir comprovante', priority: 'alta' },
      { title: 'Entrega de pedido no endereço Rua das Flores 120', description: 'Despachar motoboy e avisar cliente por whatsapp', priority: 'normal' },
      { title: 'Conferir estoque de tomate e fazer baixa', description: 'Inventário do insumo antes do jantar', priority: 'normal' },
      { title: 'Comprar cotação de queijo com fornecedor', description: 'Pedido de compra urgente para reabastecer', priority: 'alta' },
    ];
    samples.forEach((s, i) => setTimeout(() => createCard(s), i * 600));
    return send(res, 200, { seeded: samples.length });
  }

  // static frontend
  let file = p === '/' ? '/index.html' : p;
  const full = path.join(FRONT, file);
  if (full.startsWith(FRONT) && fs.existsSync(full) && fs.statSync(full).isFile()) {
    const ext = path.extname(full);
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    return send(res, 200, fs.readFileSync(full, 'utf8'), types[ext] || 'text/plain');
  }
  send(res, 404, { error: 'not found' });
});

server.listen(PORT, () => {
  log('info', `Servidor no ar em http://localhost:${PORT}`, 'system');
  console.log(`\n🍽️  Restaurante Multiagente rodando em http://localhost:${PORT}\n`);
});
