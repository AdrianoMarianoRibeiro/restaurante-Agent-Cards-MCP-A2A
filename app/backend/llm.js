'use strict';
/**
 * llm.js — Cliente LLM OpenAI-compatível (DeepSeek por padrão), zero-dep.
 * Lê credenciais de app/backend/.env. Usado pelos agentes para:
 *   - Coordenador: classificar o card e escolher o especialista.
 *   - Especialista: executar a tarefa de fato (gerar plano + resultado).
 * Se a chamada falhar, o motor cai no modo determinístico (fallback).
 */
const fs = require('fs');
const path = require('path');

function loadEnv() {
  const p = path.join(__dirname, '.env');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv();

const CFG = {
  key: process.env.LLM_API_KEY || '',
  base: (process.env.LLM_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, ''),
  model: process.env.LLM_MODEL || 'deepseek-chat',
};

const enabled = () => !!CFG.key;

function parseJSON(text) {
  if (!text) return null;
  let t = text.trim().replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch (_) {}
  const m = t.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
  return null;
}

async function chat(messages, { json = false, max_tokens = 600, temperature = 0.4, timeout_ms = 30000 } = {}) {
  const body = { model: CFG.model, messages, max_tokens, temperature };
  if (json) body.response_format = { type: 'json_object' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout_ms);
  try {
    const r = await fetch(`${CFG.base}/v1/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CFG.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!r.ok) { const txt = await r.text(); throw new Error(`LLM ${r.status}: ${txt.slice(0, 180)}`); }
    const d = await r.json();
    return { content: d.choices?.[0]?.message?.content || '', usage: d.usage };
  } finally { clearTimeout(t); }
}

module.exports = { chat, enabled, parseJSON, CFG };
