# czech-legal-ai
AI-powered legal research for Czech legal information, grounded in official sources.

## Packages

- `packages/core`: shared types (`LegalSource`, `Act`, `Provision`) and `getProvision()`. Test data: `data/acts/sb-1999-326.json` (§ 9 of 326/1999 Sb.).
- `packages/mcp-server`: MCP server (stdio) with one tool, `get_provision`.

## Development

Needs Node.js 22+ and pnpm (`corepack enable` or `npm i -g pnpm`).

```bash
pnpm install
pnpm build
pnpm test
```

Try the MCP server with the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node packages/mcp-server/dist/index.js
```

Or add it to Claude Desktop / Claude Code as a stdio server: `node <repo>/packages/mcp-server/dist/index.js`.

Law texts are consolidated texts from e-Sbírka, for information only. This project gives legal information, not legal advice.
