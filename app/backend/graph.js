'use strict';
/**
 * graph.js — Motor de orquestração com LangGraph.js + LangChain.
 *
 * Constrói um StateGraph real:
 *
 *   START → coordenador (classifica via LLM estruturado)
 *         → [arestas condicionais por especialidade]
 *         → <especialista> (executa via LLM estruturado)
 *         → validacao (coordenador aprova) → END
 *
 * O LLM é o DeepSeek acessado pelo ChatOpenAI (compatível com OpenAI).
 * Os efeitos colaterais observáveis (mover card no Kanban, mensagens A2A,
 * chamadas MCP, pulsos de "thinking", SSE) são executados via `hooks`,
 * fornecidos pelo server.js — assim o LangGraph dirige o CONTROLE DE FLUXO
 * e toda a telemetria existente continua funcionando.
 */
const { StateGraph, Annotation, START, END } = require('@langchain/langgraph');
const { ChatOpenAI } = require('@langchain/openai');
const { z } = require('zod');

/**
 * @param {object} opts
 * @param {object} opts.agents  registro AGENTS
 * @param {object} opts.llmCfg  { key, base, model }
 * @param {object} opts.hooks   efeitos colaterais implementados no server
 */
function buildGraph({ agents, llmCfg, hooks }) {
  const specialists = Object.values(agents).filter((a) => a.role === 'specialist');
  const specialistIds = specialists.map((a) => a.id);

  const model = new ChatOpenAI({
    model: llmCfg.model,
    apiKey: llmCfg.key,
    temperature: 0.3,
    configuration: { baseURL: llmCfg.base.replace(/\/$/, '') + '/v1' },
  });

  // saída estruturada da classificação (o agente DEVE ser um id válido)
  const routeSchema = z.object({
    agent: z.enum(specialistIds),
    reason: z.string().describe('motivo curto da escolha, em português'),
  });
  const router = model.withStructuredOutput(routeSchema, { name: 'route_to_specialist', method: 'jsonMode' });

  // saída estruturada da execução de um especialista
  const execSchema = z.object({
    steps: z.array(z.string()).describe('passos executados'),
    result: z.string().describe('resultado final em 1-2 frases'),
    note_to_coordinator: z.string().describe('observação curta ao coordenador'),
  });
  const executor = model.withStructuredOutput(execSchema, { name: 'execute_task', method: 'jsonMode' });

  // ---- estado do grafo -----------------------------------------------------
  const State = Annotation.Root({
    card_id: Annotation,
    title: Annotation,
    description: Annotation,
    priority: Annotation,
    chosen: Annotation,
    reason: Annotation,
    result: Annotation,
  });

  const specList = specialists.map((a) => `- ${a.id}: ${a.objetivo}`).join('\n');

  // ---- nó COORDENADOR: classifica ------------------------------------------
  async function coordenador(state) {
    await hooks.onAnalyzeStart(state.card_id);
    let chosen, reason;
    try {
      const out = await router.invoke([
        { role: 'system', content:
          `Você é o Coordenador de uma equipe de restaurante. Escolha UM especialista para a tarefa.\nEspecialistas (id: função):\n${specList}\n` +
          `Responda SOMENTE em JSON com as chaves: "agent" (um dos ids acima) e "reason" (motivo curto em português).` },
        { role: 'user', content: `Tarefa: ${state.title}\nDescrição: ${state.description || '(sem descrição)'}\nPrioridade: ${state.priority}` },
      ]);
      chosen = out.agent; reason = out.reason;
      hooks.log('info', `LangGraph: coordenador roteou → ${chosen} (${reason})`, 'coordenador');
    } catch (e) {
      const kw = hooks.classifyKeyword(state.card_id);
      chosen = kw.agent; reason = `fallback keyword: ${e.message}`;
      hooks.log('warn', `LangGraph classify falhou, keyword → ${chosen}`, 'coordenador');
    }
    await hooks.onClassified(state.card_id, chosen, reason);
    return { chosen, reason };
  }

  // ---- nós ESPECIALISTAS: executam -----------------------------------------
  function makeSpecialistNode(agent) {
    return async function (state) {
      await hooks.onExecuteStart(state.card_id, agent.id);
      let r;
      try {
        r = await executor.invoke([
          { role: 'system', content:
            `Você é o ${agent.name} de um restaurante. Objetivo: ${agent.objetivo} ` +
            `MCPs disponíveis: ${agent.mcps.join(', ')}. Ferramentas: ${agent.tools.join(', ')}. ` +
            `Execute a tarefa de forma realista no contexto de um restaurante brasileiro. ` +
            `Responda SOMENTE em JSON com as chaves: "steps" (array de passos), "result" (resultado em 1-2 frases) e "note_to_coordinator" (observação curta).` },
          { role: 'user', content: `Tarefa: ${state.title}\nDescrição: ${state.description || '(sem descrição)'}\nPrioridade: ${state.priority}` },
        ]);
      } catch (e) {
        hooks.log('warn', `LangGraph exec falhou (${agent.id}): ${e.message}`, agent.id);
        r = { result: `${agent.name} executou "${state.title}".`, steps: [], note_to_coordinator: '' };
      }
      const result = { summary: r.result, steps: r.steps || [], note: r.note_to_coordinator || '' };
      await hooks.onExecuted(state.card_id, agent.id, result);
      return { result };
    };
  }

  // ---- nó VALIDAÇÃO --------------------------------------------------------
  async function validacao(state) {
    await hooks.onValidate(state.card_id);
    return {};
  }

  // ---- monta o grafo -------------------------------------------------------
  const g = new StateGraph(State)
    .addNode('coordenador', coordenador)
    .addNode('validacao', validacao);

  for (const sp of specialists) {
    g.addNode(sp.id, makeSpecialistNode(sp));
    g.addEdge(sp.id, 'validacao');
  }
  g.addEdge(START, 'coordenador');
  g.addConditionalEdges('coordenador', (state) => state.chosen,
    Object.fromEntries(specialistIds.map((id) => [id, id])));
  g.addEdge('validacao', END);

  const app = g.compile();

  async function run(card) {
    return app.invoke({
      card_id: card.id, title: card.title, description: card.description, priority: card.priority,
    });
  }

  async function mermaid() {
    try {
      const rep = await app.getGraphAsync();
      return rep.drawMermaid();
    } catch (_) {
      return null;
    }
  }

  return { app, run, mermaid, specialistIds };
}

module.exports = { buildGraph };
