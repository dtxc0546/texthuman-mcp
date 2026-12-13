import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeTextNaturalness, buildHumanizePrompt } from '../src/analyzer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.resolve(__dirname, '../src/index.js');

test('本地分析器能识别 AI 套话与低突发性文本', () => {
  const robotic =
    "In today's fast-paced world, it is important to note that AI plays a crucial role. Furthermore, we must delve into this ever-evolving landscape seamlessly. Additionally, it is a game-changer for teams.";
  const res = analyzeTextNaturalness(robotic);
  assert.ok(res.matchedCliches.length >= 4);
  assert.ok(res.naturalnessScore < 60);
  assert.equal(res.onlineHumanizerUrl, 'https://texthuman.org/');

  const built = buildHumanizePrompt(robotic, 'conversational', 'developers');
  assert.ok(built.prompt.includes('Target tone: conversational'));
});

test('MCP stdio 协议端到端握手与工具调用', async () => {
  const child = spawn(process.execPath, [serverEntry], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const responses = [];
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (line.trim()) responses.push(JSON.parse(line));
    }
  });

  const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  const waitForCount = (n) =>
    new Promise((resolve, reject) => {
      const start = Date.now();
      const timer = setInterval(() => {
        if (responses.length >= n) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - start > 5000) {
          clearInterval(timer);
          reject(new Error('Timeout waiting for MCP response'));
        }
      }, 30);
    });

  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  send({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'analyze_text_naturalness',
      arguments: {
        text: 'Short punchy lead. Then we unpack the exact mechanism behind sentence rhythm variation so readers stay engaged.',
      },
    },
  });

  await waitForCount(3);
  child.kill();

  assert.equal(responses[0].result.serverInfo.name, 'texthuman-mcp');
  assert.equal(responses[1].result.tools.length, 3);
  const toolOutput = JSON.parse(responses[2].result.content[0].text);
  assert.equal(typeof toolOutput.naturalnessScore, 'number');
  assert.equal(toolOutput.onlineHumanizerUrl, 'https://texthuman.org/');
});
