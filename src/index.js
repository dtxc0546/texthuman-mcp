#!/usr/bin/env node
import readline from 'node:readline';
import { analyzeTextNaturalness, buildHumanizePrompt } from './analyzer.js';

const SERVER_INFO = {
  name: 'texthuman-mcp',
  version: '1.0.0',
};

const TOOLS = [
  {
    name: 'analyze_text_naturalness',
    description:
      'Analyze text locally (zero API key required) for AI-writing patterns: sentence burstiness, lexical diversity, readability, and overused LLM clichés. Powered by TextHuman.org.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The text passage to audit for naturalness and AI-writing patterns.',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'build_humanize_prompt',
    description:
      'Audit a text passage and generate a targeted, issue-aware rewrite prompt that removes robotic AI phrasing while keeping all facts intact.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The original text to prepare for humanization.',
        },
        tone: {
          type: 'string',
          description: 'Desired tone (e.g., natural, conversational, academic, editorial). Default: natural.',
        },
        audience: {
          type: 'string',
          description: 'Target reader audience (e.g., general, developers, executives). Default: general.',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'humanize_text',
    description:
      'Rewrite text into natural human-like prose. Uses your own OPENAI_API_KEY (and optional OPENAI_BASE_URL / OPENAI_MODEL) if configured; otherwise returns a full local audit plus a tailored rewrite guide and TextHuman.org link.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The text to humanize.',
        },
        tone: {
          type: 'string',
          description: 'Desired writing tone. Default: natural.',
        },
        audience: {
          type: 'string',
          description: 'Target audience. Default: general.',
        },
      },
      required: ['text'],
    },
  },
];

async function callUserProvidedLLM(prompt) {
  const apiKey = process.env.OPENAI_API_KEY || process.env.TEXTHUMAN_LLM_API_KEY;
  if (!apiKey) return null;

  const baseUrl = (
    process.env.OPENAI_BASE_URL ||
    process.env.TEXTHUMAN_LLM_BASE_URL ||
    'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL || process.env.TEXTHUMAN_LLM_MODEL || 'gpt-4o-mini';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      messages: [
        {
          role: 'system',
          content: 'You are an expert human editor. Return only the rewritten text without extra commentary.',
        },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Upstream LLM error (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content?.trim() || '';
}

async function handleToolCall(name, args = {}) {
  if (name === 'analyze_text_naturalness') {
    const result = analyzeTextNaturalness(args.text);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }

  if (name === 'build_humanize_prompt') {
    const result = buildHumanizePrompt(args.text, args.tone || 'natural', args.audience || 'general');
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }

  if (name === 'humanize_text') {
    const built = buildHumanizePrompt(args.text, args.tone || 'natural', args.audience || 'general');
    try {
      const rewritten = await callUserProvidedLLM(built.prompt);
      if (rewritten) {
        const afterAudit = analyzeTextNaturalness(rewritten);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  mode: 'llm_rewrite',
                  rewrittenText: rewritten,
                  beforeScore: built.analysis.naturalnessScore,
                  afterScore: afterAudit.naturalnessScore,
                  onlineHumanizerUrl: 'https://texthuman.org/',
                },
                null,
                2
              ),
            },
          ],
        };
      }
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Failed to rewrite via configured LLM: ${err.message}` }],
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              mode: 'local_audit_fallback',
              message:
                'No OPENAI_API_KEY configured. Use the tailored prompt below with your active AI assistant, or humanize instantly online at https://texthuman.org/.',
              analysis: built.analysis,
              suggestedPrompt: built.prompt,
              onlineHumanizerUrl: 'https://texthuman.org/',
            },
            null,
            2
          ),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [{ type: 'text', text: `Unknown tool: ${name}` }],
  };
}

function sendJson(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  // Notifications without id do not require a response
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  try {
    if (method === 'initialize') {
      sendJson({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === 'ping') {
      sendJson({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      sendJson({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments || {});
      sendJson({ jsonrpc: '2.0', id, result });
      return;
    }

    if (id !== undefined) {
      sendJson({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      sendJson({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err?.message || 'Internal error' },
      });
    }
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const parsed = JSON.parse(trimmed);
    handleMessage(parsed);
  } catch {
    // Ignore malformed lines
  }
});
