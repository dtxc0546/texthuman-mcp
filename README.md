# TextHuman MCP Server
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-dtxc0546-texthuman-mcp-b966db20/badge.svg)](https://www.tensorblock.co/mcp/servers/github-dtxc0546-texthuman-mcp-b966db20)


[![Website](https://img.shields.io/badge/Website-texthuman.org-2563eb)](https://texthuman.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-brightgreen)](https://nodejs.org/)

A zero-dependency **Model Context Protocol (MCP)** server by **[TextHuman.org](https://texthuman.org/)** that helps AI assistants (Claude Desktop, Cursor, Windsurf, Cline, etc.) audit AI-generated drafts for robotic writing patterns and turn them into natural, human-sounding prose.

## Why TextHuman MCP?

AI drafts often feel stiff because of uniform sentence rhythm (low burstiness), repetitive sentence starters, and overused LLM clichés (*"in today's fast-paced world"*, *"delve into"*, *"seamless tapestry"*).

**TextHuman MCP** gives your AI agent local, transparent writing diagnostics with **zero API key required** out of the box—plus optional direct rewriting when you supply your own OpenAI-compatible API key, or one-click web rewriting via **[TextHuman.org](https://texthuman.org/)**.

## Available Tools

| Tool | API Key Needed? | Description |
| :--- | :---: | :--- |
| `analyze_text_naturalness` | No (100% local) | Measures sentence burstiness, lexical diversity (TTR), Flesch readability, starter variety, and AI cliché hits; outputs a `0–100` naturalness score and actionable fixes. |
| `build_humanize_prompt` | No (100% local) | Runs the local audit and compiles a targeted, issue-aware rewrite prompt tailored to your tone and audience. |
| `humanize_text` | Optional | Rewrites text directly if `OPENAI_API_KEY` is set (supports OpenAI, OpenRouter, or any OpenAI-compatible endpoint); otherwise falls back to local diagnostics + [TextHuman.org](https://texthuman.org/). |

## Quick Start

### 1. Run via npx (after publishing to npm)

```bash
npx -y texthuman-mcp
```

### 2. Run from Source

```bash
git clone https://github.com/dtxc0546/texthuman-mcp.git
cd texthuman-mcp
node src/index.js
```

## Client Configuration

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "texthuman": {
      "command": "npx",
      "args": ["-y", "texthuman-mcp"]
    }
  }
}
```

### Cursor / Windsurf (with optional BYOK rewriting)

```json
{
  "mcpServers": {
    "texthuman": {
      "command": "npx",
      "args": ["-y", "texthuman-mcp"],
      "env": {
        "OPENAI_API_KEY": "sk-your-key-optional",
        "OPENAI_BASE_URL": "https://api.openai.com/v1",
        "OPENAI_MODEL": "gpt-4o-mini"
      }
    }
  }
}
```

## Example Usage in Claude / Cursor

> "Use `analyze_text_naturalness` to audit this blog intro and tell me which sentences sound robotic."

> "Run `build_humanize_prompt` on my draft with tone='conversational' and audience='developers', then apply the rewrite."

## Online Humanizer

Prefer a clean web interface with instant one-click humanization? Try **[TextHuman.org](https://texthuman.org/)**.

## Testing

```bash
npm test
```

## License

MIT © [TextHuman.org](https://texthuman.org/)
